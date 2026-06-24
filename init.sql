CREATE TABLE IF NOT EXISTS gateway_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sensor_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    unit_of_measurement VARCHAR(20),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS gateways (
    id SERIAL PRIMARY KEY,
    gateway_type_id INTEGER REFERENCES gateway_types(id) ON DELETE RESTRICT,
    mac_address VARCHAR(17) NOT NULL UNIQUE,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'offline',
    last_seen_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sensors (
    id SERIAL PRIMARY KEY,
    gateway_id INTEGER REFERENCES gateways(id) ON DELETE CASCADE,
    sensor_type_id INTEGER REFERENCES sensor_types(id) ON DELETE RESTRICT,
    hardware_uid VARCHAR(100) NOT NULL,
    name VARCHAR(100),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_gateway_sensor UNIQUE (gateway_id, hardware_uid)
);

CREATE TABLE IF NOT EXISTS logs (
    id BIGSERIAL PRIMARY KEY,
    gateway_id INTEGER REFERENCES gateways(id) ON DELETE CASCADE,
    sensor_id INTEGER REFERENCES sensors(id) ON DELETE CASCADE,
    payload JSONB NOT NULL,
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Indices for high-speed IoT data streaming ingestion optimization
CREATE INDEX IF NOT EXISTS idx_logs_gateway_id ON logs(gateway_id);
CREATE INDEX IF NOT EXISTS idx_logs_sensor_id ON logs(sensor_id);
CREATE INDEX IF NOT EXISTS idx_logs_recorded_at ON logs(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_payload_jsonb ON logs USING gin(payload);

-- Initial Base Seeds
INSERT INTO gateway_types (name, description) VALUES
('Raspberry Pi 4', 'Single-board computer gateway client'),
('Industrial Gateway G2', 'Heavy-duty factory communication module')
ON CONFLICT (name) DO NOTHING;

INSERT INTO sensor_types (name, unit_of_measurement, description) VALUES
('Temperature', '°C', 'Ambient/machinery thermal level'),
('Pneumatic Pressure', 'PSI', 'Air pressure verification for inflatables')
ON CONFLICT (name) DO NOTHING;