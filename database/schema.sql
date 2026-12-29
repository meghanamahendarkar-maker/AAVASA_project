-- AAVASA Relational Database Schema (PostgreSQL compatible)
-- Local development uses lightweight SQLite with equivalent tables initialized by backend/main.py.

CREATE TABLE IF NOT EXISTS users (
    id              SERIAL PRIMARY KEY,
    email           VARCHAR(255) UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    full_name       VARCHAR(160) NOT NULL,
    role            VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'builder', 'admin')),
    company_name    VARCHAR(160),
    phone           VARCHAR(40),
    is_verified     BOOLEAN DEFAULT FALSE,
    is_demo         BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS properties (
    id                  SERIAL PRIMARY KEY,
    listing_code        VARCHAR(32) UNIQUE NOT NULL,
    builder_id          INTEGER REFERENCES users(id),
    title               VARCHAR(200) NOT NULL,
    tagline             VARCHAR(260),
    listing_type        VARCHAR(10) NOT NULL CHECK (listing_type IN ('rent', 'sale')),
    property_type       VARCHAR(60) NOT NULL,
    city                VARCHAR(100) NOT NULL,
    locality            VARCHAR(140) NOT NULL,
    address             TEXT NOT NULL,
    latitude            DOUBLE PRECISION,
    longitude           DOUBLE PRECISION,
    monthly_rent        INTEGER,
    sale_price          BIGINT,
    security_deposit    INTEGER,
    maintenance_monthly INTEGER,
    brokerage_fee       INTEGER,
    utilities_monthly   INTEGER,
    furnishing_charges  INTEGER,
    lease_duration      VARCHAR(80),
    carpet_area_sqft    INTEGER NOT NULL,
    built_up_area_sqft  INTEGER,
    bedrooms            INTEGER NOT NULL,
    bathrooms           INTEGER NOT NULL,
    floor_number        INTEGER,
    total_floors        INTEGER,
    parking_slots       INTEGER DEFAULT 0,
    furnishing_status   VARCHAR(60) NOT NULL,
    availability_date   VARCHAR(40),
    description         TEXT,
    amenities_json      TEXT DEFAULT '[]',
    images_json         TEXT DEFAULT '[]',
    floor_plan_url      TEXT,
    video_url           TEXT,
    virtual_tour_url    TEXT,
    has_3d_experience   BOOLEAN DEFAULT FALSE,
    data_source         VARCHAR(40) DEFAULT 'builder_provided',
    is_verified         BOOLEAN DEFAULT FALSE,
    is_demo             BOOLEAN DEFAULT TRUE,
    is_featured         BOOLEAN DEFAULT FALSE,
    status              VARCHAR(30) DEFAULT 'under_review'
                        CHECK (status IN ('draft', 'under_review', 'approved', 'action_required', 'rejected', 'inactive')),
    review_feedback     TEXT,
    nearby_metro_km     DOUBLE PRECISION,
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS saved_properties (
    user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
    property_id INTEGER REFERENCES properties(id) ON DELETE CASCADE,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS enquiries (
    id          SERIAL PRIMARY KEY,
    property_id INTEGER REFERENCES properties(id) ON DELETE CASCADE,
    user_id     INTEGER REFERENCES users(id),
    name        VARCHAR(160) NOT NULL,
    email       VARCHAR(255) NOT NULL,
    phone       VARCHAR(40),
    message     TEXT NOT NULL,
    status      VARCHAR(30) DEFAULT 'open',
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS visit_requests (
    id              SERIAL PRIMARY KEY,
    property_id     INTEGER REFERENCES properties(id) ON DELETE CASCADE,
    user_id         INTEGER REFERENCES users(id),
    preferred_date  VARCHAR(40) NOT NULL,
    preferred_slot  VARCHAR(40) NOT NULL,
    notes           TEXT,
    status          VARCHAR(30) DEFAULT 'pending',
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS designs_3d (
    id           SERIAL PRIMARY KEY,
    user_id      INTEGER REFERENCES users(id),
    property_id  INTEGER REFERENCES properties(id),
    title        VARCHAR(180) NOT NULL,
    style_preset VARCHAR(80) NOT NULL,
    scene_json   TEXT NOT NULL,
    is_demo      BOOLEAN DEFAULT TRUE,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS media_uploads (
    id            SERIAL PRIMARY KEY,
    uploader_id   INTEGER REFERENCES users(id),
    property_id   INTEGER REFERENCES properties(id),
    original_name VARCHAR(255) NOT NULL,
    stored_name   VARCHAR(255) NOT NULL,
    media_type    VARCHAR(40) NOT NULL,
    size_bytes    BIGINT NOT NULL,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id          SERIAL PRIMARY KEY,
    actor_id    INTEGER REFERENCES users(id),
    actor_name  VARCHAR(160) NOT NULL,
    actor_role  VARCHAR(20) NOT NULL,
    action      VARCHAR(120) NOT NULL,
    target_type VARCHAR(60),
    target_id   VARCHAR(80),
    details     TEXT,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city);
CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(status);
CREATE INDEX IF NOT EXISTS idx_properties_listing_type ON properties(listing_type);
CREATE INDEX IF NOT EXISTS idx_enquiries_property ON enquiries(property_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at DESC);
