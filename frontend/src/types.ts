export type UserRole = 'customer' | 'builder' | 'admin';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  company_name?: string | null;
  phone?: string | null;
  is_verified: boolean;
  is_demo: boolean;
}

export type ListingStatus =
  | 'draft'
  | 'under_review'
  | 'approved'
  | 'action_required'
  | 'rejected'
  | 'inactive';

export interface Property {
  id: number;
  listing_code: string;
  builder_id?: number | null;
  title: string;
  tagline?: string | null;
  listing_type: 'rent' | 'sale';
  property_type: string;
  city: string;
  locality: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  monthly_rent?: number | null;
  sale_price?: number | null;
  security_deposit?: number | null;
  maintenance_monthly?: number | null;
  brokerage_fee?: number | null;
  utilities_monthly?: number | null;
  furnishing_charges?: number | null;
  lease_duration?: string | null;
  carpet_area_sqft: number;
  built_up_area_sqft?: number | null;
  bedrooms: number;
  bathrooms: number;
  floor_number?: number | null;
  total_floors?: number | null;
  parking_slots: number;
  furnishing_status: string;
  availability_date?: string | null;
  description?: string | null;
  amenities: string[];
  images: string[];
  floor_plan_url?: string | null;
  video_url?: string | null;
  virtual_tour_url?: string | null;
  has_3d_experience: boolean;
  data_source: 'verified' | 'builder_provided' | 'estimated';
  is_verified: boolean;
  is_demo: boolean;
  is_featured: boolean;
  status: ListingStatus;
  review_feedback?: string | null;
  nearby_metro_km?: number | null;
  builder_company?: string | null;
  builder_name?: string | null;
  builder_phone?: string | null;
  builder_email?: string | null;
}

export interface Enquiry {
  id: number;
  property_id?: number | null;
  property_title?: string | null;
  listing_code?: string | null;
  name: string;
  email: string;
  phone?: string | null;
  message: string;
  status: string;
  created_at?: string;
}

export interface VisitRequest {
  id: number;
  property_id: number;
  property_title?: string;
  locality?: string;
  customer_name?: string;
  preferred_date: string;
  preferred_slot: string;
  notes?: string;
  status: string;
  created_at?: string;
}

export interface SavedDesign3D {
  id: number;
  property_id?: number | null;
  title: string;
  style_preset: string;
  scene_json: {
    lighting: LightingMood;
    wallColor: string;
    floorTone: string;
    roomWidth?: number;
    roomDepth?: number;
    items: PlacedFurniture[];
  };
  is_demo: boolean;
  updated_at?: string;
}

export type LightingMood = 'daylight' | 'golden' | 'evening';

export type FurnitureCategory =
  | 'Sofas'
  | 'Beds'
  | 'Tables'
  | 'Lighting'
  | 'TV & Storage'
  | 'Rugs'
  | 'Plants'
  | 'Decor';

export interface FurnitureCatalogItem {
  sku: string;
  name: string;
  category: FurnitureCategory;
  dimensionsLabel: string;
  defaultColor: string;
  defaultFinish: string;
  swatches: { name: string; hex: string }[];
  kind:
    | 'sofa'
    | 'bed'
    | 'coffee_table'
    | 'dining_table'
    | 'tv_unit'
    | 'wardrobe'
    | 'lamp'
    | 'rug'
    | 'plant'
    | 'chair'
    | 'vase';
  defaultScale: number;
}

export interface PlacedFurniture {
  uid: string;
  sku: string;
  name: string;
  kind: FurnitureCatalogItem['kind'];
  category: FurnitureCategory;
  x: number;
  z: number;
  rotationDeg: number;
  scale: number;
  color: string;
  finish: string;
}

export interface AuditLogEntry {
  id: number;
  actor_name: string;
  actor_role: string;
  action: string;
  target_type?: string;
  target_id?: string;
  details?: string;
  created_at?: string;
}
