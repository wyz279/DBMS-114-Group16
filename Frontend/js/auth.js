document.addEventListener('DOMContentLoaded', function() {
    initAuthForms();
});

function initAuthForms() {
    const loginForm = document.getElementById('form-login');
    const signupForm = document.getElementById('form-signup');
    if (loginForm)  loginForm.addEventListener('submit', handleLogin);
    if (signupForm) signupForm.addEventListener('submit', handleSignup);
}

window.switchForm = function(formName) {
    const loginForm  = document.getElementById('form-login');
    const signupForm = document.getElementById('form-signup');
    const tabLogin   = document.getElementById('tab-login');
    const tabSignup  = document.getElementById('tab-signup');

    if (formName === 'login') {
        loginForm?.classList.add('active');    signupForm?.classList.remove('active');
        tabLogin?.classList.add('active');     tabSignup?.classList.remove('active');
    } else {
        loginForm?.classList.remove('active'); signupForm?.classList.add('active');
        tabLogin?.classList.remove('active');  tabSignup?.classList.add('active');
    }
};

function showBanner(message, type = 'error') {
    document.querySelectorAll('.auth-banner').forEach(el => el.remove());

    const palette = {
        success: { bg: '#4CAF50', shadow: 'rgba(76,175,80,0.4)'    },
        welcome: { bg: '#8367C7', shadow: 'rgba(131,103,199,0.4)'  },
        error:   { bg: '#e74c3c', shadow: 'rgba(231,76,60,0.4)'    },
    };
    const { bg, shadow } = palette[type] ?? palette.error;

    const banner = document.createElement('div');
    banner.className  = 'auth-banner';
    banner.textContent = message;
    banner.style.cssText = `
        position: fixed; top: 24px; left: 50%; transform: translateX(-50%);
        background: ${bg}; color: #fff; padding: 14px 30px;
        border-radius: 10px; font-size: 15px; font-weight: 700;
        box-shadow: 0 4px 20px ${shadow}; z-index: 9999;
        white-space: nowrap; opacity: 0; transition: opacity 0.3s ease;
    `;
    document.body.appendChild(banner);
    requestAnimationFrame(() => { banner.style.opacity = '1'; });

    if (type === 'error') {
        setTimeout(() => {
            banner.style.opacity = '0';
            setTimeout(() => banner.remove(), 300);
        }, 3000);
    }

    return banner; 
}

// ── 登入 ──────────────────────────────────────────────────────
async function handleLogin(event) {
    event.preventDefault();
    const email = this.querySelector('input[type="email"]').value;
    const password = this.querySelector('input[type="password"]').value;

    try {
        const response = await fetch("http://127.0.0.1:3000/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
        });
        const data = await response.json();

        if (data.success) {
            // 🌟 1. 確保拿到真實 ID (涵蓋 id, user_id, _id)
            const realUser = data.user;
            realUser.user_id = realUser.user_id || realUser.id || realUser._id;
            
            console.log("登入成功！準備存入的使用者資料：", realUser);
            
            localStorage.setItem("currentUser", JSON.stringify(realUser));
            localStorage.setItem("jwtToken", data.token);
            
            showBanner(`Welcome back, ${realUser.nickname || realUser.username}!`, 'welcome');
            setTimeout(() => { window.location.href = "index.html"; }, 2000);
        } else {
            showBanner("Login failed: " + data.message, 'error');
        }
    } catch (error) {
        console.error("登入錯誤:", error);
        showBanner("Cannot connect to server. Please make sure the backend is running.", 'error');
    }
}

// ── 註冊 ──────────────────────────────────────────────────────
async function handleSignup(event) {
    event.preventDefault();

    const username        = this.querySelector('input[placeholder^="Real Name"]').value;
    const nickname        = this.querySelector('input[placeholder="How others see you"]').value;
    const email           = this.querySelector('input[type="email"]').value;
    const password        = document.getElementById('reg-pw').value;
    const passwordConfirm = document.getElementById('reg-pw-confirm').value;

    // 欄位驗證
    if (!username || !nickname || !email || !password) {
        showBanner('Please fill in all required fields.', 'error');
        return;
    }
    if (password.length < 8) {
        showBanner('Password must be at least 8 characters.', 'error');
        return;
    }
    if (password !== passwordConfirm) {
        showBanner('Passwords do not match.', 'error');
        return;
    }
    if (!email.endsWith('@nccu.edu.tw')) {
        showBanner('Email must be an NCCU email address (@nccu.edu.tw).', 'error');
        return;
    }

    try {
        const response = await fetch("http://127.0.0.1:3000/auth/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, nickname, campusEmail: email, password })
        });

        const data = await response.json();

        if (data.success) {
            const banner = showBanner('Account created! Please log in with your new credentials.', 'success');
            setTimeout(() => {
                banner.style.opacity = '0';
                setTimeout(() => banner.remove(), 300);
                window.switchForm('login');
            }, 2000);
        } else {
            showBanner("Registration failed: " + data.message, 'error');
        }
    } catch (error) {
        console.error("註冊錯誤:", error);
        showBanner("Cannot connect to server. Please make sure the backend is running.", 'error');
    }
}