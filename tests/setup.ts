// Setup test environment variables
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-institutional-jwt-secret-key-32bytes!';
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'test-institutional-aes-256-key-32bytes!';
process.env.WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'test-institutional-webhook-secret-key-32bytes!';
