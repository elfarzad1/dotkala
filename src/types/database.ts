export type UserRole = 'admin' | 'seller' | 'visitor';

export interface CompanyMenuItemConfig {
  enabled: boolean;
  customTitleFa?: string;
  customTitleEn?: string;
}

export type CompanyMenuKey = 
  | 'rug'            // کفپوش غیرتکرارپذیر (فرش، گلیم، اسلب بزرگ)
  | 'table-rug'      // دیوارپوش غیرتکرارپذیر (تابلوفرش، قاب عکس، آینه)
  | 'floor-covering' // کفپوش تکرارپذیر (پارکت، سرامیک، کاشی)
  | 'wall-covering'  // دیوارپوش تکرارپذیر (کاغذدیواری، آجرنما)
  | 'expo'           // نمایشگاه هوشمند مجازی (3D Expo)
  | 'final-test'     // آتلیه و تست انتخاب نهایی (Multi-Product Test)
  | 'premade-decor'; // دیدن فرش در دکور آماده (Premade Decor Fitting)

export type CompanyMenuConfig = {
  [key in CompanyMenuKey]?: CompanyMenuItemConfig;
} & { productCategoryAccess?: ProductType[]; maxImageSizeMb?: number };

export type BaseProductType =
  | 'rug'            // کفپوش‌های تکرارنشدنی (فرش، گلیم، اسلب بزرگ)
  | 'floor-covering' // کفپوش‌های تکرارشدنی (سنگ، پارکت، سرامیک)
  | 'table-rug'      // دیوارپوش‌های تکرارنشدنی (تابلوفرش، قاب عکس، نقاشی)
  | 'wall-covering'; // دیوارپوش‌های تکرارشدنی (کاغذدیواری، آجرنما، سنگ دیوار)

export type ProductType = BaseProductType | (string & {});

export type CategoryFilterKey =
  | 'color'
  | 'material'
  | 'weave'
  | 'size'
  | 'price'
  | 'collection'
  | 'hashtags';

export interface CategoryMaterialOption {
  value: string;
  labelFa: string;
  labelEn: string;
}

export interface CategoryHashtagOption {
  fa: string;
  en: string;
}

export interface CategoryDefinition {
  id: string;
  slug: string;
  slugAliases?: string[];
  nameFa: string;
  nameEn: string;
  descriptionFa?: string;
  descriptionEn?: string;
  baseType: BaseProductType;
  filtersConfig: CategoryFilterKey[];
  hashtags: CategoryHashtagOption[];
  materialsConfig: CategoryMaterialOption[];
  coverImage?: string;
  sortOrder: number;
  isActive: boolean;
  priceInquiryOnly?: boolean;
  showLastPriceOnInquiry?: boolean;
  unitLabelFa?: string;
  unitLabelEn?: string;
  maxOrderQty?: number | null;
  hasSizeVariants?: boolean;
  createdAt: number;
}

export interface StoreCollection {
  id: string;
  sellerId: string;
  nameFa: string;
  nameEn?: string;
  slug: string;
  description?: string;
  sortOrder: number;
  discountPercent?: number | null;
  discountStartsAt?: number | null;
  discountEndsAt?: number | null;
  discountUpdatedAt?: number | null;
  createdAt: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  displayNameEn?: string;
  role: UserRole;
  favorites: string[]; // List of product IDs
  createdAt: number;
  allowedCategories?: string[]; // Undefined preserves access for existing sellers
  maxImageSizeMb?: number;
  uploadLimit?: number; // Maximum uploads allowed for sellers
  maxCollections?: number; // Maximum store collections allowed (default 5)
  membershipExpiresAt?: number; // Expire timestamp for membership
  isSuspended?: boolean; // Expired or manual suspended status
  banReason?: string; // Optional reason set by Admin when banning user
  allowDirectChat?: boolean; // Per-seller toggle controlling direct customer chat (default false)
  phoneNumber?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: number;
  emailVerified?: boolean;
  emailVerifiedAt?: number;
  location?: string;
  companyLogo?: string;
  companySlogan?: string;
  companyDescription?: string;
  customMenuConfig?: CompanyMenuConfig;
  defaultLanguage?: 'fa' | 'en';
  storeSortOrder?: number;
}

export type ProductStockStatus =
  | 'in_stock'
  | 'out_of_stock_renewable'
  | 'out_of_stock_permanent';

export type HeroSlideTargetType = 'category' | 'studio' | 'premade-decor' | 'url';

export interface HeroSlide {
  id: string;
  label?: string;
  labelEn?: string;
  title: string;
  titleEn?: string;
  description?: string;
  descriptionEn?: string;
  actionLabel: string;
  actionLabelEn?: string;
  actionEnabled?: boolean;
  targetType: HeroSlideTargetType;
  targetValue: string;
  imageUrl: string;
  overlayEnabled: boolean;
  overlayColor: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: number;
}

export interface SiteCmsSettings {
  brandNameFa: string;
  brandNameEn: string;
  brandSloganFa: string;
  brandSloganEn: string;
  logoUrl: string;
  aboutHeroEyebrowFa: string;
  aboutHeroEyebrowEn: string;
  aboutHeroTitleFa: string;
  aboutHeroTitleEn: string;
  aboutHeroDescriptionFa: string;
  aboutHeroDescriptionEn: string;
  aboutPartnerTitleFa: string;
  aboutPartnerTitleEn: string;
  aboutPartnerDescriptionFa: string;
  aboutPartnerDescriptionEn: string;
  contactHeroEyebrowFa: string;
  contactHeroEyebrowEn: string;
  contactHeroTitleFa: string;
  contactHeroTitleEn: string;
  contactHeroDescriptionFa: string;
  contactHeroDescriptionEn: string;
  contactAddressFa: string;
  contactAddressEn: string;
  contactPhones: string;
  contactEmail: string;
  contactHoursFa: string;
  contactHoursEn: string;
  footerSummaryFa: string;
  footerSummaryEn: string;
  footerTrustNoteFa: string;
  footerTrustNoteEn: string;
  updatedAt?: number;
}

export interface RecentProductEntry {
  productId: string;
  viewedAt: number;
}

export interface ProductItem {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerNameEn?: string;
  titleFa: string;
  titleEn: string;
  descriptionFa?: string;
  descriptionEn?: string;
  imageUrl: string; // Cloud storage URL
  category: ProductType;
  categorySlug?: string;
  collectionId?: string | null;
  tags: string[]; // AI auto-generated & custom hashtags
  color: string; // e.g., 'red', 'cream', 'blue', 'gray'
  material: string; // e.g., 'silk', 'wool', 'stone', 'wood'
  createdAt: number;
  approved?: boolean; // Moderation approval status (default is true unless flagged/pending)
  moderationStatus?: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string | null;
  arAspectRatio?: number | null; // Internal image aspect ratio (width/height) used exclusively for 3D/AR mesh proportions
  hasNudity?: boolean; // Detected nudity or sexual content status
  width?: number; // Physical default width in cm
  height?: number; // Physical default height in cm
  price?: number | null;
  stockStatus?: ProductStockStatus;
  outOfStockAt?: number | null;
  renewalDeadlineAt?: number | null;
  discountPercent?: number | null;
  discountStartsAt?: number | null;
  discountEndsAt?: number | null;
  discountUpdatedAt?: number | null;
  unitLabelFa?: string | null;
  unitLabelEn?: string | null;
  maxOrderQty?: number | null;
  sizeVariants?: ProductSizeVariant[];
  salesCount?: number;
  avgRating?: number;
  reviewCount?: number;
}

export interface ProductSizeVariant {
  id: string;
  label: string;
  widthCm: number;
  heightCm: number;
  price: number;
}

export interface UserInteraction {
  id: string;
  userId: string | null;
  productId: string;
  productTitle: string;
  category: ProductType;
  tags: string[];
  action: 'click' | 'favorite' | 'simulate';
  timestamp: number;
}

export interface ProductReview {
  id: string;
  productId: string;
  productTitle: string;
  sellerId: string;
  sellerName?: string;
  userId: string;
  userName: string;
  userEmail?: string;
  rating: number; // 1 to 5
  comment: string;
  createdAt: number; // timestamp
  isFlaggedByAI?: boolean;
  aiModerationReason?: string;
  moderationStatus?: 'pending' | 'approved' | 'rejected';
  productImageUrl?: string;
  photos?: string[];
  isVerifiedBuyer?: boolean;
}

export type BroadcastScope = 'sellers' | 'customers' | 'all';

export interface ChatRoutingSettings {
  allowSellerChat: boolean;
  ccSellerChatsToAdmin: boolean;
  updatedAt?: number;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  userId: string;
  userName: string;
  userEmail?: string;
  senderRole: 'user' | 'seller' | 'admin';
  senderName: string;
  targetRole?: 'admin' | 'seller';
  sellerId?: string;
  sellerName?: string;
  routedToAdmin?: boolean;
  text: string;
  type?: 'chat' | 'price_inquiry';
  broadcastScope?: BroadcastScope | null;
  broadcastTitle?: string;
  productRef?: {
    id: string;
    title: string;
    sellerName?: string;
    sellerId?: string;
    imageUrl?: string;
  };
  attachmentUrl?: string;
  attachmentExpiresAt?: number;
  createdAt: number;
  readByAdmin: boolean;
  readByUser: boolean;
  readBySeller?: boolean;
}

export interface ChatConversationSummary {
  threadId: string;
  userId: string;
  userName: string;
  userEmail: string;
  targetRole: 'admin' | 'seller';
  sellerId?: string;
  sellerName?: string;
  lastMessage: ChatMessage;
  unreadByAdminCount: number;
  unreadBySellerCount: number;
  totalMessages: number;
  hasPriceInquiry: boolean;
  routedToAdmin: boolean;
}

export interface ContactMessage {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  senderName: string;
  senderPhone: string;
  senderEmail: string;
  message: string;
  createdAt: number;
  status: 'unread' | 'read' | 'replied';
  reply?: string;
  repliedAt?: number;
  type?: 'contact' | 'price_inquiry';
  productRef?: {
    id: string;
    title: string;
    sellerName?: string;
    sellerId?: string;
    imageUrl?: string;
  };
}

export interface MagazineArticle {
  id: string;
  titleFa: string;
  titleEn?: string;
  slug: string;
  categoryFa: string;
  categoryEn?: string;
  readTimeFa: string;
  readTimeEn?: string;
  targetKeywords: string[];
  seoScore: number;
  estimatedMonthlyTraffic: number;
  summaryFa: string;
  summaryEn?: string;
  contentFa: string;
  contentEn?: string;
  author: string;
  publishedAt: string;
  coverImage?: string;
  isAiGenerated?: boolean;
}

export interface UserAddress {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  recipientPhone: string;
  province: string;
  city: string;
  address: string;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isDefault: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface OrderItemRecord {
  id: string;
  product_id?: string;
  product_title: string;
  product_image_url?: string | null;
  variant_id?: string | null;
  variant_label?: string | null;
  seller_id?: string | null;
  quantity: number;
  unit_price: string | number;
}

export type OrderStatus = 'pending_payment' | 'submitted' | 'processing' | 'completed' | 'cancelled';
export type PaymentMethodType = 'cod' | 'card_to_card' | 'online';
export type PaymentStatusType = 'cod_pending' | 'pending_verification' | 'verified' | 'rejected';
export type ReturnRequestStatus = 'pending' | 'approved' | 'rejected';
export type ReturnRequestType = 'cancel' | 'return';

export interface OrderRecord {
  id: string;
  invoice_number: string;
  user_id?: string | null;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  address_id?: string | null;
  shipping_latitude?: number | null;
  shipping_longitude?: number | null;
  shipping_postal_code?: string | null;
  notes?: string | null;
  status: OrderStatus | string;
  payment_method?: PaymentMethodType | string | null;
  payment_status?: PaymentStatusType | string | null;
  receipt_number?: string | null;
  payment_reviewed_by?: string | null;
  payment_reviewed_at?: number | string | null;
  payment_admin_note?: string | null;
  subtotal_amount?: number | string | null;
  coupon_code?: string | null;
  coupon_discount_amount?: number | string | null;
  total_amount: number | string;
  order_total_amount?: number | string | null;
  return_request_status?: ReturnRequestStatus | null;
  return_request_type?: ReturnRequestType | null;
  return_reason?: string | null;
  return_admin_note?: string | null;
  return_requested_at?: number | string | null;
  return_resolved_at?: number | string | null;
  created_at: number | string;
  items: OrderItemRecord[];
}

export interface DiscountCoupon {
  id: string;
  code: string;
  title?: string | null;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount: number;
  maxTotalUses?: number | null;
  isActive: boolean;
  startsAt?: number | null;
  expiresAt?: number | null;
  usedCount?: number;
  totalDiscounted?: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface ProductQuestion {
  id: string;
  productId: string;
  productTitle: string;
  productImageUrl?: string | null;
  sellerId?: string | null;
  userId: string;
  userName: string;
  userEmail?: string | null;
  question: string;
  answer?: string | null;
  answeredById?: string | null;
  answeredByName?: string | null;
  answeredByRole?: string | null;
  moderationStatus: 'pending' | 'approved' | 'rejected';
  createdAt: number;
  answeredAt?: number | null;
}
