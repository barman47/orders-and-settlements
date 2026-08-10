import { connect, Mongoose, set } from 'mongoose';
import { config } from './config';

let conn: Mongoose;

export const connectDB = async () => {
    try {
        conn = await connect(`${config.MONGO_URI}`, {
            autoCreate: true,
            autoIndex: true
        });
        
        console.log(`MongoDB Connected: ${conn.connection.host}`);
        
        if (process.env.NODE_ENV === 'development') {
            set('debug', true);
        }
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
};

export const disconnectDB = async () => {
    try {
        await conn.disconnect();
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
};