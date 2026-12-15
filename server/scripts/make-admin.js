// Usage: npm run make-admin -- user@example.com
import { connectDb, disconnectDb } from '../src/db.js';
import { User } from '../src/models/User.js';

const email = process.argv[2]?.toLowerCase();
if (!email) throw new Error('Usage: npm run make-admin -- <email>');
await connectDb(process.env.MONGODB_URI);
const user = await User.findOneAndUpdate({ email }, { role: 'admin' }, { new: true });
console.log(user ? `${user.email} is now admin` : `No user with email ${email}`);
await disconnectDb();
