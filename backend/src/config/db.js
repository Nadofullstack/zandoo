import mongoose from 'mongoose';
import env from './env.js';

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(env.database.mongoUri);
    console.log(`✅ MongoDB connecté : ${conn.connection.host}`);

    /* Migrations idempotentes (index…) : en arrière-plan, n'empêchent pas le démarrage */
    import('./migrations.js').then(({ executerMigrations }) => executerMigrations()).catch(() => {});
  } catch (error) {
    console.error(`❌ Erreur de connexion MongoDB : ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;
