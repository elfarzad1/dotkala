/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { getClientSeoOverrides, SEOProps, updateDynamicMetaTags } from '../utils/seo';

export default function SEO(props: SEOProps) {
  useEffect(() => {
    let active = true;
    updateDynamicMetaTags(props);
    getClientSeoOverrides().then((overrides) => {
      if (active && overrides.length > 0) {
        updateDynamicMetaTags(props, overrides);
      }
    });
    return () => {
      active = false;
    };
  }, [
    props.title,
    props.description,
    props.image,
    props.url,
    props.type,
    props.language,
    props.category,
    props.categoryDef?.slug,
    props.categoryDef?.nameFa,
    props.categoryDef?.nameEn,
    props.product?.id,
    props.product?.nameFa,
    props.product?.nameEn,
    props.price,
    props.priceInquiryOnly,
    props.stockStatus,
    props.sellerName,
    props.article?.slug,
    props.article?.title,
    props.breadcrumbs?.length,
    props.noIndex,
    props.seoEntityType,
    props.seoEntityKey,
    props.ratingStats?.reviewCount,
    props.ratingStats?.avgRating,
  ]);

  return null;
}
