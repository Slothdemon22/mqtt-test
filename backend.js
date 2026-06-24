const mqtt = require('mqtt');
const { Pool } = require('pg');

// 1. DATABASE CONTAINER CONNECTION CONFIGURATION
const pool = new Pool({
    user: 'awan_admin',
    host: process.env.DB_HOST || 'localhost',
    database: 'awan_iot_platform',
    password: 'YourSuperSecureCloudPassword123!',
    port: 5432,
    max: 20
});

// 2. MQTT BROKER CONTAINER CONFIGURATION WITH PERSISTENT QUEUING SETTINGS
const MQTT_BROKER = process.env.MQTT_HOST || 'mqtt://localhost:1883'; 
const client = mqtt.connect(MQTT_BROKER, {
    clientId: 'awan_sports_main_backend_processor', // Strict fixed ID required for queuing
    clean: false, // Tells Mosquitto broker to retain data loops while offline
    keepalive: 60
});

client.on('connect', (connack) => {
    console.log(`🚀 Ingestion backend connected safely to MQTT Broker.`);
    
    if (connack.sessionPresent) {
        console.log('📦 Reconnected! Mosquitto is actively draining backlogged queue streams...');
    } else {
        console.log('📡 Clean network session established. Subscribing to factory tracks...');
        // Subscribe with QoS 1 to enforce message tracking guarantees
        client.subscribe('awansports/production/+/logs', { qos: 1 }); 
    }
});

// 3. TELEMETRY RECORD PROCESSING PIPELINE
client.on('message', async (topic, message) => {
    let dbClient;
    try {
        console.log(`\n📨 Message processing triggered via topic: [${topic}]`);
        const data = JSON.parse(message.toString());

        const { 
            gateway_mac, gateway_name, gateway_type,
            sensor_uid, sensor_name, sensor_type, 
            payload 
        } = data;

        dbClient = await pool.connect();
        await dbClient.query('BEGIN');

        // Upsert Gateway Type Catalog
        const gatewayTypeRes = await dbClient.query(`
            INSERT INTO gateway_types (name) VALUES ($1) 
            ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id;
        `, [gateway_type]);
        const gatewayTypeId = gatewayTypeRes.rows[0].id;

        // Upsert Sensor Type Catalog
        const sensorTypeRes = await dbClient.query(`
            INSERT INTO sensor_types (name) VALUES ($1) 
            ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id;
        `, [sensor_type]);
        const sensorTypeId = sensorTypeRes.rows[0].id;

        // Upsert Physical Gateway Entry
        const gatewayRes = await dbClient.query(`
            INSERT INTO gateways (mac_address, gateway_type_id, name, status, last_seen_at) 
            VALUES ($1, $2, $3, 'online', NOW()) 
            ON CONFLICT (mac_address) DO UPDATE SET 
                name = COALESCE(EXCLUDED.name, gateways.name),
                status = 'online', last_seen_at = NOW() RETURNING id;
        `, [gateway_mac, gatewayTypeId, gateway_name]);
        const gatewayId = gatewayRes.rows[0].id;

        // Upsert Physical Linked Sensor Instance
        const sensorRes = await dbClient.query(`
            INSERT INTO sensors (gateway_id, sensor_type_id, hardware_uid, name, is_active) 
            VALUES ($1, $2, $3, $4, TRUE) 
            ON CONFLICT (gateway_id, hardware_uid) DO UPDATE SET 
                name = COALESCE(EXCLUDED.name, sensors.name), is_active = TRUE RETURNING id;
        `, [gatewayId, sensorTypeId, sensor_uid, sensor_name]);
        const sensorId = sensorRes.rows[0].id;

        // Append to Ingestion Log Ledger
        await dbClient.query(`
            INSERT INTO logs (gateway_id, sensor_id, payload) VALUES ($1, $2, $3);
        `, [gatewayId, sensorId, JSON.stringify(payload)]);

        await dbClient.query('COMMIT');
        console.log(`✅ Database entries resolved for Sensor ID: ${sensorId} / Gateway ID: ${gatewayId}`);

    } catch (err) {
        if (dbClient) await dbClient.query('ROLLBACK');
        console.error('❌ Data Stream Ingestion Failure:', err.message);
    } finally {
        if (dbClient) dbClient.release();
    }
});

process.on('SIGTERM', async () => {
    await pool.end();
    client.end();
    process.exit(0);
});