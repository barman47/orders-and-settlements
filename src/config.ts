import dotenv from 'dotenv';

dotenv.config({});

class Config {
    public PORT: number | undefined;
    public CLIENT_URL: string | undefined;
    public ALLOWED_ORIGINS: string | undefined;
    public NODE_ENV: string | undefined;
    public MONGO_URI: string | undefined;
    public JWT_SECRET: string | undefined;
    public JWT_EXPIRE: string | undefined;
    public REFRESH_TOKEN_EXPIRE: string | undefined;
    public REFRESH_TOKEN_SECRET: string | undefined;

    constructor() {
        this.PORT = +`${process.env.PORT}` || 4000;
        this.CLIENT_URL = process.env.CLIENT_URL || '';
        this.ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '';
        this.NODE_ENV = process.env.NODE_ENV || '';
        this.MONGO_URI = process.env.MONGO_URI || '';
        this.JWT_SECRET = process.env.JWT_SECRET || '';
        this.JWT_EXPIRE = process.env.JWT_EXPIRE || '';
        this.REFRESH_TOKEN_EXPIRE = process.env.REFRESH_TOKEN_EXPIRE || '';
        this.REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || process.env.JWT_SECRET || '';
    }
}

export const config: Config = new Config();