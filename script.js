// API Configuration
const API_URL = 'http://localhost:3000/api';
let token = localStorage.getItem('adminToken');

window.onload = function() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('checkin')) {
        // User has scanned the QR and is here to check in
        document.getElementById('authForm').style.display = 'block';
    } else {
        // This is the main landing page, show the QR code
        generateLandingQR();
        document.getElementById('landingQR').style.display = 'block';
    }
};

function generateLandingQR() {
    const qrContainer = document.getElementById('landingQrcodeContainer');
    qrContainer.innerHTML = ""; // Clear previous QR

    // URL for check-in. Using location.origin and pathname is robust.
    const checkinUrl = `${window.location.origin}${window.location.pathname}?checkin=true`;

    new QRCode(qrContainer, {
        text: checkinUrl,
        width: 256,
        height: 256,
        correctLevel: QRCode.CorrectLevel.H
    });

    // Make it downloadable after a short delay for rendering
    setTimeout(() => {
        const canvas = qrContainer.querySelector('canvas');
        if (canvas) document.getElementById('downloadQR').href = canvas.toDataURL('image/png');
    }, 500);
}

// Spinner functions
function showSpinner() {
    document.getElementById('loadingSpinner').style.display = 'block';
}
function hideSpinner() {
    document.getElementById('loadingSpinner').style.display = 'none';
}

// QR Scanner
let qrScanner;
function showScanner() {
    document.getElementById('scanner').style.display = 'block';
    qrScanner = new QrScanner(document.getElementById('qr-video'), result => {
        console.log('QR Code:', result);
        // Assume QR contains service ID; trigger auth
        stopScan();
        document.getElementById('authForm').style.display = 'block';
    });
    qrScanner.start();
}
function stopScan() {
    qrScanner.stop();
    document.getElementById('scanner').style.display = 'none';
}

// Authenticate User
async function authenticate() {
    const query = document.getElementById('authQuery').value.trim();
    if (!query) return alert('Please enter your name, email, or phone number.');

    showSpinner();
    try {
        const response = await fetch(`${API_URL}/members/search`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
        });

        const data = await response.json();

        if (response.ok && data.user) {
            showPopup(`Welcome to church, ${data.user.firstName}!`);
            markAttendance(data.user._id);
            document.getElementById('authForm').style.display = 'none'; // Hide form on success
        } else {
            showSelectionModal();
        }
    } catch (error) {
        console.error('Error:', error);
        alert('An error occurred during authentication.');
    } finally {
        hideSpinner();
    }
}
 
// Show Registration Form
function showForm(isNew) {
    document.getElementById('form').style.display = 'block';
    document.getElementById('form').setAttribute('data-isNew', isNew);
}

// Register User
async function register() {
    const name = document.getElementById('regName').value;
    const email = document.getElementById('regEmail').value;
    const phone = document.getElementById('regPhone').value;
    const dob = document.getElementById('regDob').value;
    const address = document.getElementById('regAddress').value;
    const department = document.getElementById('regDepartment').value;
    const isNew = document.getElementById('form').getAttribute('data-isNew') === 'true';
    
    showSpinner();
    try {
        const response = await fetch(`${API_URL}/members`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ firstName: name.split(' ')[0], lastName: name.split(' ').slice(1).join(' '), email, phone, dob, address, department, isMember: isNew })
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || 'Registration failed');
        }

        const newUser = await response.json();
        const message = isNew ? `Welcome to Grace Family International Church! We are glad to have you, ${newUser.firstName}.` : `Welcome to church, ${newUser.firstName}.`;
        
        showPopup(message);
        markAttendance(newUser._id);
        document.getElementById('form').style.display = 'none';
    } catch (error) {
        alert(error.message);
    } finally {
        hideSpinner();
    }
}

// Mark Attendance
async function markAttendance(id) {
    await fetch(`${API_URL}/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: id })
    });
    // Refresh list if admin is viewing
    if(document.getElementById('admin').style.display === 'block') searchMember();
}

function confirmAndMark(id, name) {
    if (confirm(`Are you sure you want to mark attendance for ${name}?`)) {
        markAttendance(id);
    }
}

// Show Popup
function showPopup(message) {
    document.getElementById('popup').innerText = message;
    document.getElementById('popup').style.display = 'block';
    setTimeout(() => document.getElementById('popup').style.display = 'none', 3000);
}

// Admin Functions
async function showAdminLogin() {
    try {
        const res = await fetch(`${API_URL}/admin/exists`);
        const data = await res.json();
        
        document.getElementById('landingQR').style.display = 'none'; // Hide main content

        if (data.exists) {
            document.getElementById('adminLogin').style.display = 'block';
        } else {
            document.getElementById('adminSetup').style.display = 'block'; // Show setup form
        }
    } catch (e) {
        alert('Could not connect to the server to verify admin status.');
    }
}

async function createAdmin() {
    const password = document.getElementById('setupAdminPassword').value;
    const confirmPassword = document.getElementById('confirmAdminPassword').value;

    if (password !== confirmPassword) return alert('Passwords do not match.');
    if (password.length < 6) return alert('Password must be at least 6 characters long.');

    showSpinner();
    try {
        const res = await fetch(`${API_URL}/admin/create`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (res.status === 201 && data.token) {
            token = data.token;
            localStorage.setItem('adminToken', token);
            document.getElementById('adminSetup').style.display = 'none';
            document.getElementById('admin').style.display = 'block';
            searchMember(); // Load all members
        } else {
            alert(data.error || 'Could not create admin account.');
        }
    } catch (e) {
        alert('An error occurred during admin creation.');
    } finally {
        hideSpinner();
    }
}

async function verifyAdmin() {
    const password = document.getElementById('adminPassword').value.trim();
    showSpinner();
    try {
        const res = await fetch(`${API_URL}/admin/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (data.token) {
            token = data.token;
            localStorage.setItem('adminToken', token);
            document.getElementById('adminLogin').style.display = 'none';
            document.getElementById('admin').style.display = 'block';
            searchMember(); // Load all
        } else {
            alert(data.error || 'Invalid Password');
        }
    } catch (e) { alert('Login Error'); } finally {
        hideSpinner();
    }
}

function logoutAdmin() {
    token = null;
    localStorage.removeItem('adminToken');
    document.getElementById('admin').style.display = 'none';
    document.getElementById('databaseView').style.display = 'none';
    // Go back to the main landing page view
    document.getElementById('landingQR').style.display = 'block';
    // Hide other forms that might be open
    document.getElementById('adminLogin').style.display = 'none';
    document.getElementById('adminSetup').style.display = 'none';
}

function showHome() {
    document.getElementById('admin').style.display = 'none';
    document.getElementById('databaseView').style.display = 'none';
    document.getElementById('landingQR').style.display = 'block';
}

async function searchMember() {
    const query = document.getElementById('search').value;
    showSpinner();
    try {
        const res = await fetch(`${API_URL}/members?query=${query}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.status === 401 || res.status === 403) {
            alert('Session expired. Please login again.');
            logoutAdmin();
            return;
        }

        const list = await res.json();
        displayMembers(list);
    } catch (e) {
        console.error(e);
        alert('Error searching members. Please check your connection or login again.');
    } finally {
        hideSpinner();
    }
}

function displayMembers(list) {
    const ul = document.getElementById('memberList');
    ul.innerHTML = '';
    const today = new Date().toISOString().split('T')[0];
    
    list.forEach(m => {
        const li = document.createElement('li');
        const isPresent = m.attendance.some(date => date.startsWith(today));

        li.innerHTML = `
            <span>${m.firstName} ${m.lastName} (${m.phone})</span>
            <span>
                ${isPresent 
                    ? '<b style="color:green">Present</b>' 
                    : `<button onclick="confirmAndMark('${m._id}', '${m.firstName} ${m.lastName}')">Clock In</button>`
                } 
            </span>
        `;
        ul.appendChild(li);
    });
}

// Admin Quick Check-In
async function adminQuickCheckIn() {
    const query = document.getElementById('adminQuickInput').value.trim();
    if (!query) return alert('Please enter Name, Email, or Phone.');

    showSpinner();
    try {
        // Reuse the search endpoint
        const res = await fetch(`${API_URL}/members?query=${query}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const list = await res.json();

        if (list.length === 1) {
            // Exact match found, mark attendance immediately
            const user = list[0];
            if (confirm(`Mark attendance for ${user.firstName} ${user.lastName}?`)) {
                await markAttendance(user._id);
                alert(`Attendance marked for ${user.firstName} ${user.lastName}`);
                document.getElementById('adminQuickInput').value = ''; // Clear input
            }
        } else if (list.length === 0) {
            showSelectionModal();
        } else {
            // Multiple found, show them in the search list below
            alert('Multiple members found. Please select from the list below.');
            displayMembers(list);
        }
    } catch (e) {
        alert('Error during quick check-in.');
    } finally {
        hideSpinner();
    }
}

function showSelectionModal() {
    document.getElementById('selectionModal').style.display = 'block';
}
function handleSelection(isNew) {
    document.getElementById('selectionModal').style.display = 'none';
    showForm(isNew);
}
function closeSelection() {
    document.getElementById('selectionModal').style.display = 'none';
}

// Full Database View
async function showDatabase() {
    document.getElementById('admin').style.display = 'none';
    document.getElementById('databaseView').style.display = 'block';
    
    showSpinner();
    try {
        const res = await fetch(`${API_URL}/members`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const list = await res.json();
        renderDatabaseTable(list);
    } catch (e) {
        alert('Failed to load database.');
    } finally {
        hideSpinner();
    }
}

function hideDatabase() {
    document.getElementById('databaseView').style.display = 'none';
    document.getElementById('admin').style.display = 'block';
}

function renderDatabaseTable(list) {
    const tbody = document.getElementById('dbTableBody');
    tbody.innerHTML = '';
    list.forEach(m => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${m.firstName} ${m.lastName}</td>
            <td>${m.email || '-'}</td>
            <td>${m.phone || '-'}</td>
            <td>${m.dob || '-'}</td>
            <td>${m.address || '-'}</td>
            <td>${m.department || '-'}</td>
        `;
        tbody.appendChild(tr);
    });
}

function filterDatabase() {
    const filter = document.getElementById('dbSearch').value.toLowerCase();
    const rows = document.getElementById('dbTableBody').getElementsByTagName('tr');
    
    for (let i = 0; i < rows.length; i++) {
        const text = rows[i].textContent || rows[i].innerText;
        rows[i].style.display = text.toLowerCase().indexOf(filter) > -1 ? "" : "none";
    }
}

// QR Generation
function showQrGenerator() {
    document.getElementById('admin').style.display = 'none';
    document.getElementById('qrGenerator').style.display = 'block';
}

function generateQR() {
    const serviceId = document.getElementById('serviceId').value;
    if(!serviceId) return alert("Enter Service ID");
    
    document.getElementById('qrcode').innerHTML = "";
    new QRCode(document.getElementById("qrcode"), {
        text: serviceId,
        width: 128,
        height: 128
    });
}