const session = require('express-session');
const express = require('express');
const bodyParser = require('body-parser');
const mysql = require('mysql');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
app.use(bodyParser.json());

app.use(session({
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false }
}));

// Serve static files from the `public` folder
app.use(express.static(path.join(__dirname, 'public')));

// 🔐 AUTH MIDDLEWARE
function isAuthenticated(req, res, next) {
    if (req.session.user) return next();
    res.redirect('/login');
}

// Multer setup for handling profile image uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = path.join(__dirname, 'public', 'images');
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const unique = Date.now() + '-' + file.originalname.replace(/\s+/g, '-');
        cb(null, unique);
    }
});
const upload = multer({ storage: storage });

// Connection to database
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '', 
    database: 'studentyearbook'
});

db.connect((err) => {
    if (err) {
        console.error('Database connection error:', err);
        return;
    } else {
        console.log('Connection to the MySQL database successful.');
    }
});

app.use(bodyParser.urlencoded({ extended: true }));

// ROUTES
// Root route - redirect to login
app.get('/', (req, res) => {
    res.redirect('/login');
});

// Login page
app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// Yearbook dashboard (protected)
app.get('/yearbook', isAuthenticated, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'yearbook.html'));
});

// 🔐 LOGIN ROUTE
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    
    const sql = 'SELECT * FROM users WHERE username = ?';
    db.query(sql, [username], (err, results) => {
        if (err) {
            console.error('Database error:', err);
            return res.status(500).json({ error: 'Database error' });
        }
        
        if (results.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const user = results[0];
        
        if (password !== user.password) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        req.session.user = { id: user.id, username: user.username };
        res.json({ success: true });
    });
});

// 🔓 LOGOUT
app.post('/api/logout', (req, res) => {
    req.session.destroy(() => {
        res.json({ success: true });
    });
});

// API: return list of students with name, motto, profile picture
app.get('/api/students', (req, res) => {
    const sql = 'SELECT id, name, motto, profile_pic FROM students ORDER BY created_at DESC';
    db.query(sql, (err, results) => {
        if (err) {
            console.error('Error fetching students:', err);
            return res.status(500).json({ error: 'Database error' });
        }
        res.json(results);
    });
});

// Accept new student via multipart/form-data (fields: name, motto, profile)
app.post('/api/students', upload.single('profile'), (req, res) => {
    const { name, motto } = req.body;
    let profilePath = '';
    if (req.file && req.file.filename) {
        profilePath = path.posix.join('images', req.file.filename);
    }

    const sql = 'INSERT INTO students (name, motto, profile_pic) VALUES (?, ?, ?)';
    db.query(sql, [name, motto, profilePath], (err, result) => {
        if (err) {
            console.error('Error inserting student:', err);
            return res.status(500).json({ error: 'Database error' });
        }
        res.json({ success: true, id: result.insertId });
    });
});

// Update student (PUT) - fields: name, motto, optional file 'profile'
app.put('/api/students/:id', upload.single('profile'), (req, res) => {
    const id = req.params.id;
    const { name, motto } = req.body;
    let newProfile = null;
    if (req.file && req.file.filename) {
        newProfile = path.posix.join('images', req.file.filename);
    }

    db.query('SELECT profile_pic FROM students WHERE id = ?', [id], (err, rows) => {
        if (err) {
            console.error('Error fetching existing student:', err);
            return res.status(500).json({ error: 'Database error' });
        }
        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: 'Student not found' });
        }

        const oldProfile = rows[0].profile_pic;
        const sql = newProfile
            ? 'UPDATE students SET name = ?, motto = ?, profile_pic = ? WHERE id = ?'
            : 'UPDATE students SET name = ?, motto = ? WHERE id = ?';
        const params = newProfile ? [name, motto, newProfile, id] : [name, motto, id];

        db.query(sql, params, (err2) => {
            if (err2) {
                console.error('Error updating student:', err2);
                return res.status(500).json({ error: 'Database error' });
            }

            // delete old image file when replaced
            if (newProfile && oldProfile) {
                const oldPath = path.join(__dirname, 'public', oldProfile);
                fs.unlink(oldPath, (e) => {
                    if (e) console.error('Error deleting old image:', e);
                });
            }

            res.json({ success: true });
        });
    });
});

// Delete student
app.delete('/api/students/:id', (req, res) => {
    const id = req.params.id;
    db.query('SELECT profile_pic FROM students WHERE id = ?', [id], (err, rows) => {
        if (err) {
            console.error('Error fetching student for delete:', err);
            return res.status(500).json({ error: 'Database error' });
        }
        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: 'Student not found' });
        }
        const profile = rows[0].profile_pic;
        db.query('DELETE FROM students WHERE id = ?', [id], (err2) => {
            if (err2) {
                console.error('Error deleting student:', err2);
                return res.status(500).json({ error: 'Database error' });
            }
            if (profile) {
                const toDel = path.join(__dirname, 'public', profile);
                fs.unlink(toDel, (e) => {
                    if (e) console.error('Error deleting image file:', e);
                });
            }
            res.json({ success: true });
        });
    });
});

// Start the server
const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});