let temp2FAToken = '';
let pendingUserName = '';

const authTabs = document.getElementById('authTabs');
const tabLoginBtn = document.getElementById('tabLoginBtn');
const tabRegisterBtn = document.getElementById('tabRegisterBtn');

const loginForm = document.getElementById('loginForm');
const inputLoginUser = document.getElementById('inputLoginUser');
const inputLoginPass = document.getElementById('inputLoginPass');

const registerForm = document.getElementById('registerForm');
const inputRegUser = document.getElementById('inputRegUser');
const inputRegPass = document.getElementById('inputRegPass');
const inputRegPassConfirm = document.getElementById('inputRegPassConfirm');

const twoFactorForm = document.getElementById('twoFactorForm');
const inputOtp = document.getElementById('inputOtp');
const generatedOtpCode = document.getElementById('generatedOtpCode');
const btnBackToLogin = document.getElementById('btnBackToLogin');

function showLoginForm() {
    authTabs.classList.remove('hidden');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
    twoFactorForm.classList.add('hidden');

    tabLoginBtn.className = 'flex-1 py-3 text-center border-b-2 border-blue-600 text-blue-600 bg-white transition';
    tabRegisterBtn.className = 'flex-1 py-3 text-center border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition';
}

function showRegisterForm() {
    authTabs.classList.remove('hidden');
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    twoFactorForm.classList.add('hidden');

    tabRegisterBtn.className = 'flex-1 py-3 text-center border-b-2 border-blue-600 text-blue-600 bg-white transition';
    tabLoginBtn.className = 'flex-1 py-3 text-center border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition';
}

tabLoginBtn.addEventListener('click', showLoginForm);
tabRegisterBtn.addEventListener('click', showRegisterForm);

// Đăng ký tài khoản
registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const userName = inputRegUser.value.trim();
    const password = inputRegPass.value.trim();
    const confirmPass = inputRegPassConfirm.value.trim();

    if (password !== confirmPass) {
        showToast('Mật khẩu xác nhận không khớp', 'error');
        return;
    }

    try {
        const res = await fetch(`${AUTH_SERVICE_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userName, password })
        });
        const data = await res.json();

        if (res.ok && data.success) {
            showToast('Đăng ký tài khoản thành công');
            inputLoginUser.value = userName;
            inputLoginPass.value = password;
            registerForm.reset();
            showLoginForm();
        } else {
            showToast(data.message || 'Đăng ký không thành công', 'error');
        }
    } catch (err) {
        showToast('Lỗi kết nối máy chủ xác thực: ' + err.message, 'error');
    }
});

// Đăng nhập bước 1
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const userName = inputLoginUser.value.trim();
    const password = inputLoginPass.value.trim();

    try {
        const res = await fetch(`${AUTH_SERVICE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userName, password })
        });
        const data = await res.json();

        if (res.ok && data.requires2FA) {
            temp2FAToken = data.tempToken;
            pendingUserName = userName;
            generatedOtpCode.textContent = data.otpCode || '123456';

            authTabs.classList.add('hidden');
            loginForm.classList.add('hidden');
            registerForm.classList.add('hidden');
            twoFactorForm.classList.remove('hidden');

            inputOtp.value = '';
            inputOtp.focus();
            showToast('Vui lòng nhập mã xác thực 2FA');
        } else {
            showToast(data.message || 'Tài khoản hoặc mật khẩu không đúng', 'error');
        }
    } catch (err) {
        showToast('Lỗi kết nối: ' + err.message, 'error');
    }
});

// Xác thực 2FA bước 2
twoFactorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const otpCode = inputOtp.value.trim();

    try {
        const res = await fetch(`${AUTH_SERVICE_URL}/verify-2fa`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tempToken: temp2FAToken,
                userName: pendingUserName,
                otpCode
            })
        });
        const data = await res.json();

        if (res.ok && data.token) {
            location.replace('http://localhost:3001/');
        } else {
            showToast(data.message || 'Mã xác thực không hợp lệ', 'error');
        }
    } catch (err) {
        showToast('Lỗi xác thực: ' + err.message, 'error');
    }
});

btnBackToLogin.addEventListener('click', showLoginForm);
