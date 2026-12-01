import 'dotenv/config';

const required = ['DATABASE_URL'];
for (const key of required) {
    if (!process.env[key]) throw new Error(`Missing env variable: ${key}`);
}

export const env = {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT) || 5000,
    databaseUrl: process.env.DATABASE_URL,
};