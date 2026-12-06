import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logError, sendErrorResponse } from './logger';
import { validateFullAddressInput } from '../src/utils/addressValidation';

function mapAddressRow(row: any) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    label: String(row.label || 'خانه'),
    recipientName: String(row.recipient_name),
    recipientPhone: String(row.recipient_phone),
    province: String(row.province || 'تهران'),
    city: String(row.city || 'تهران'),
    address: String(row.address),
    postalCode: row.postal_code ? String(row.postal_code) : null,
    latitude: row.latitude == null ? null : Number(row.latitude),
    longitude: row.longitude == null ? null : Number(row.longitude),
    isDefault: Boolean(row.is_default),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function localAddressesRouter(pool: Pool) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      const result = await pool.query(
        `SELECT id, user_id, label, recipient_name, recipient_phone, province, city, address, postal_code, latitude, longitude, is_default, created_at, updated_at
         FROM public.user_addresses
         WHERE user_id = $1
         ORDER BY is_default DESC, updated_at DESC
         LIMIT 30`,
        [actor.uid]
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ addresses: result.rows.map(mapAddressRow) });
    } catch (err) {
      logError({ category: 'address', action: 'LIST_ADDRESSES_FAILED', message: 'Failed to list addresses', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Addresses unavailable.');
    }
  });

  router.post('/', async (req, res) => {
    const {
      label = 'خانه',
      recipientName,
      recipientPhone,
      province = 'تهران',
      city = 'تهران',
      address,
      postalCode = '',
      latitude,
      longitude,
      isDefault = false,
    } = req.body || {};

    const validated = validateFullAddressInput({
      label,
      recipientName,
      recipientPhone,
      province,
      city,
      address,
      postalCode,
      latitude,
      longitude,
    });
    if (!validated.valid || !validated.data) {
      return sendErrorResponse(res, 400, validated.error || 'اطلاعات آدرس معتبر نیست.');
    }
    const clean = validated.data;

    const client = await pool.connect().catch(() => null);
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.is_suspended) return sendErrorResponse(res, 403, 'حساب کاربری شما مسدود است.');

      await client.query('BEGIN');
      const countRes = await client.query(
        'SELECT count(*)::int AS cnt FROM public.user_addresses WHERE user_id = $1',
        [actor.uid]
      );
      const existingCount = Number(countRes.rows[0]?.cnt || 0);
      if (existingCount >= 25) {
        await client.query('ROLLBACK');
        return sendErrorResponse(res, 400, 'حداکثر ۲۵ آدرس ذخیره‌شده مجاز است.');
      }

      const makeDefault = Boolean(isDefault) || existingCount === 0;
      if (makeDefault) {
        await client.query('UPDATE public.user_addresses SET is_default = false WHERE user_id = $1', [actor.uid]);
      }

      const now = Date.now();
      const id = crypto.randomUUID();
      const inserted = await client.query(
        `INSERT INTO public.user_addresses
          (id, user_id, label, recipient_name, recipient_phone, province, city, address, postal_code, latitude, longitude, is_default, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)
         RETURNING id, user_id, label, recipient_name, recipient_phone, province, city, address, postal_code, latitude, longitude, is_default, created_at, updated_at`,
        [
          id,
          actor.uid,
          clean.label,
          clean.recipientName,
          clean.recipientPhone,
          clean.province,
          clean.city,
          clean.address,
          clean.postalCode,
          clean.latitude,
          clean.longitude,
          makeDefault,
          now,
        ]
      );
      await client.query('COMMIT');
      return res.status(201).json({ address: mapAddressRow(inserted.rows[0]) });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'address', action: 'CREATE_ADDRESS_FAILED', message: 'Failed to save address', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'ذخیره آدرس ناموفق بود.');
    } finally {
      client.release();
    }
  });

  router.patch('/:id', async (req, res) => {
    const {
      label = 'خانه',
      recipientName,
      recipientPhone,
      province = 'تهران',
      city = 'تهران',
      address,
      postalCode = '',
      latitude,
      longitude,
      isDefault,
    } = req.body || {};

    const validated = validateFullAddressInput({
      label,
      recipientName,
      recipientPhone,
      province,
      city,
      address,
      postalCode,
      latitude,
      longitude,
    });
    if (!validated.valid || !validated.data) {
      return sendErrorResponse(res, 400, validated.error || 'اطلاعات آدرس معتبر نیست.');
    }
    const clean = validated.data;

    const client = await pool.connect().catch(() => null);
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.is_suspended) return sendErrorResponse(res, 403, 'حساب کاربری شما مسدود است.');

      await client.query('BEGIN');
      const existing = await client.query(
        'SELECT id, is_default FROM public.user_addresses WHERE id = $1 AND user_id = $2',
        [req.params.id, actor.uid]
      );
      if (!existing.rowCount) {
        await client.query('ROLLBACK');
        return res.sendStatus(404);
      }

      const nextDefault = typeof isDefault === 'boolean' ? isDefault : Boolean(existing.rows[0].is_default);
      if (nextDefault) {
        await client.query('UPDATE public.user_addresses SET is_default = false WHERE user_id = $1 AND id <> $2', [
          actor.uid,
          req.params.id,
        ]);
      }

      const updated = await client.query(
        `UPDATE public.user_addresses
         SET label = $1, recipient_name = $2, recipient_phone = $3, province = $4, city = $5,
             address = $6, postal_code = $7, latitude = $8, longitude = $9, is_default = $10, updated_at = $11
         WHERE id = $12 AND user_id = $13
         RETURNING id, user_id, label, recipient_name, recipient_phone, province, city, address, postal_code, latitude, longitude, is_default, created_at, updated_at`,
        [
          clean.label,
          clean.recipientName,
          clean.recipientPhone,
          clean.province,
          clean.city,
          clean.address,
          clean.postalCode,
          clean.latitude,
          clean.longitude,
          nextDefault,
          Date.now(),
          req.params.id,
          actor.uid,
        ]
      );
      await client.query('COMMIT');
      return res.json({ address: mapAddressRow(updated.rows[0]) });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'address', action: 'UPDATE_ADDRESS_FAILED', message: 'Failed to update address', statusCode: 503, meta: { addressId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'ویرایش آدرس ناموفق بود.');
    } finally {
      client.release();
    }
  });

  router.patch('/:id/default', async (req, res) => {
    const client = await pool.connect().catch(() => null);
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      await client.query('BEGIN');
      const found = await client.query('SELECT id FROM public.user_addresses WHERE id = $1 AND user_id = $2', [
        req.params.id,
        actor.uid,
      ]);
      if (!found.rowCount) {
        await client.query('ROLLBACK');
        return res.sendStatus(404);
      }
      await client.query('UPDATE public.user_addresses SET is_default = false WHERE user_id = $1', [actor.uid]);
      const updated = await client.query(
        `UPDATE public.user_addresses
         SET is_default = true, updated_at = $1
         WHERE id = $2 AND user_id = $3
         RETURNING id, user_id, label, recipient_name, recipient_phone, province, city, address, postal_code, latitude, longitude, is_default, created_at, updated_at`,
        [Date.now(), req.params.id, actor.uid]
      );
      await client.query('COMMIT');
      return res.json({ address: mapAddressRow(updated.rows[0]) });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'address', action: 'SET_DEFAULT_ADDRESS_FAILED', message: 'Failed to set default address', statusCode: 503, meta: { addressId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'تغییر آدرس پیش‌فرض ناموفق بود.');
    } finally {
      client.release();
    }
  });

  router.delete('/:id', async (req, res) => {
    const client = await pool.connect().catch(() => null);
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      await client.query('BEGIN');
      const deleted = await client.query(
        'DELETE FROM public.user_addresses WHERE id = $1 AND user_id = $2 RETURNING id, is_default',
        [req.params.id, actor.uid]
      );
      if (!deleted.rowCount) {
        await client.query('ROLLBACK');
        return res.sendStatus(404);
      }
      if (deleted.rows[0].is_default) {
        await client.query(
          `UPDATE public.user_addresses
           SET is_default = true
           WHERE id = (
             SELECT id FROM public.user_addresses WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1
           )`,
          [actor.uid]
        );
      }
      await client.query('COMMIT');
      return res.json({ ok: true });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'address', action: 'DELETE_ADDRESS_FAILED', message: 'Failed to delete address', statusCode: 503, meta: { addressId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'حذف آدرس ناموفق بود.');
    } finally {
      client.release();
    }
  });

  return router;
}
