const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI || 'mongodb://mongo:27017/church_attendance', {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    useCreateIndex: true
}).catch(error => console.error('MongoDB connection error:', error));

// Schemas
const MemberSchema = new mongoose.Schema({
    firstName: String,
    lastName: String,
    email: { type: String, unique: true, sparse: true },
    phone: { type: String, unique: true, sparse: true },
    dob: String,
    address: String,
    department: String,
    isMember: Boolean,
    attendance: [Date]
});
const Member = mongoose.model('Member', MemberSchema);

const AdminSchema = new mongoose.Schema({
    passwordHash: String
});
const Admin = mongoose.model('Admin', AdminSchema);

// Middleware for protected routes
const auth = (req, res, next) => {
    const token = req.headers['authorization']?.split(' ')[1];
    if (!token) return res.status(401).send('Access Denied');
    try {
        jwt.verify(token, 'secretKey'); // In production, use a proper secret from env vars
        next();
    } catch (err) { res.status(400).send('Invalid Token'); }
};

// --- Admin Routes ---

// Check if an admin account exists
app.get('/api/admin/exists', async (req, res) => {
    try {
        const adminCount = await Admin.countDocuments();
        res.json({ exists: adminCount > 0 });
    } catch (error) {
        res.status(500).json({ error: 'Server error checking admin status.' });
    }
});

// Create the first admin account
app.post('/api/admin/create', async (req, res) => {
    try {
        const adminCount = await Admin.countDocuments();
        if (adminCount > 0) {
            return res.status(400).json({ error: 'Admin account already exists.' });
        }

        const { password } = req.body;
        if (!password || password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);
        const admin = new Admin({ passwordHash });
        await admin.save();

        const token = jwt.sign({ _id: admin._id }, 'secretKey');
        res.status(201).json({ token });
    } catch (error) {
        res.status(500).json({ error: 'Server error creating admin.' });
    }
});

// Admin Login
app.post('/api/admin/login', async (req, res) => {
    try {
        const admin = await Admin.findOne();
        if (!admin) {
            return res.status(400).json({ error: 'No admin account has been set up.' });
        }

        const validPass = await bcrypt.compare(req.body.password, admin.passwordHash);
        if (!validPass) return res.status(400).json({ error: 'Invalid Password' });

        const token = jwt.sign({ _id: admin._id }, 'secretKey');
        res.json({ token });
    } catch (error) {
        res.status(500).json({ error: 'Server error during login.' });
    }
});


// --- Member & Attendance Routes ---

// Search Member (Public for Auth flow)
app.post('/api/members/search', async (req, res) => {
    const { query } = req.body;
    if (!query) {
        return res.status(400).json({ error: 'Query is required.' });
    }

    const searchCriteria = [];
    
    // Add criteria for email and phone (case-insensitive for email)
    searchCriteria.push({ email: query.toLowerCase() });
    searchCriteria.push({ phone: query });

    // Add criteria for name (regex match)
    const nameRegex = new RegExp(query, 'i');
    searchCriteria.push({ firstName: nameRegex });
    searchCriteria.push({ lastName: nameRegex });

    try {
        const user = await Member.findOne({ $or: searchCriteria });
        res.json({ user });
    } catch (error) {
        console.error("Search error:", error);
        res.status(500).json({ error: 'Server error during member search.' });
    }
});

// Register Member
app.post('/api/members', async (req, res) => {
    const member = new Member(req.body);
    try {
        await member.save();
        res.status(201).json(member);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({ error: 'A member with this email or phone already exists.' });
        }
        res.status(500).json({ error: 'Registration failed.' });
    }
});

// Mark Attendance
app.post('/api/attendance', async (req, res) => {
    const { userId } = req.body;
    const member = await Member.findById(userId);
    if (!member) return res.status(404).json({ error: 'Member not found.' });

    const today = new Date();
    const alreadyMarked = member.attendance.some(d =>
        d.toISOString().split('T')[0] === today.toISOString().split('T')[0]
    );

    if (!alreadyMarked) {
        member.attendance.push(today);
        await member.save();
    }
    res.json(member);
});

// Get Members (Admin only)
app.get('/api/members', auth, async (req, res) => {
    const query = req.query.query || '';
    const regex = new RegExp(query, 'i');
    const members = await Member.find({
        $or: [{ firstName: regex }, { lastName: regex }, { email: regex }, { phone: regex }]
    }).sort({ firstName: 1 }).select('+attendance');
    res.json(members);
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));