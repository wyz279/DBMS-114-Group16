/* ========================================
   認證頁 JavaScript - 表單切換和驗證
   ======================================== */

document.addEventListener('DOMContentLoaded', function() {
    initAuthForms();
});

/**
 * 初始化認證表單
 */
function initAuthForms() {
    const loginForm = document.getElementById('form-login');
    const signupForm = document.getElementById('form-signup');

    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }

    if (signupForm) {
        signupForm.addEventListener('submit', handleSignup);
    }
}

/**
 * 切換登錄/註冊表單
 * @param {string} formName - 要切換的表單名稱 ('login' 或 'signup')
 */
function switchForm(formName) {
    const loginForm = document.getElementById('form-login');
    const signupForm = document.getElementById('form-signup');
    const tabLogin = document.getElementById('tab-login');
    const tabSignup = document.getElementById('tab-signup');

    if (formName === 'login') {
        loginForm?.classList.add('active');
        signupForm?.classList.remove('active');
        tabLogin?.classList.add('active');
        tabSignup?.classList.remove('active');
    } else {
        loginForm?.classList.remove('active');
        signupForm?.classList.add('active');
        tabLogin?.classList.remove('active');
        tabSignup?.classList.add('active');
    }
}

/**
 * 處理登錄表單提交
 * @param {Event} event - 表單提交事件
 */
async function handleLogin(event) {
    event.preventDefault();
    console.log("1. 登入按鈕已觸發");

    const email = this.querySelector('input[type="email"]').value;
    const password = this.querySelector('input[type="password"]').value;

    try {
        console.log("2. 開始 Fetch users.json...");
        const response = await fetch('users.json');
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const text = await response.text(); // 先讀取成文字
        console.log("3. 讀取到的原始內容是:", text);

        const data = JSON.parse(text); // 手動轉換成 JSON
        console.log("4. JSON 解析成功:", data);
        
        const user = data.users.find(u => u.email === email && u.password === password);

        if (user) {
            localStorage.setItem('currentUser', JSON.stringify(user));
            alert('Welcome back, ' + user.nickname + '!');
            window.location.href = 'index.html'; 
        } else {
            alert('Invalid email or password');
        }
        
    } catch (error) {
        console.error('5. 偵錯回報 - 錯誤訊息:', error.message);
        console.error('5. 偵錯回報 - 完整內容:', error);
        alert('發生錯誤：' + error.message);
    }
}

/**
 * 處理註冊表單提交
 * @param {Event} event - 表單提交事件
 */
async function handleSignup(event) {
    event.preventDefault();

    const fullName = this.querySelector('input[type="text"]').value;
    const nickname = this.querySelectorAll('input[type="text"]')[1].value;
    const email = this.querySelector('input[type="email"]').value;
    const password = document.getElementById('reg-pw').value;
    const passwordConfirm = document.getElementById('reg-pw-confirm').value;

    // 驗證
    if (!fullName || !nickname || !email) {
        alert('Please fill in all required fields');
        return;
    }

    if (!validateEmail(email)) {
        alert('Please enter a valid campus email (@edu.tw)');
        return;
    }

    if (password.length < 8) {
        alert('Password must be at least 8 characters');
        return;
    }

    if (password !== passwordConfirm) {
        alert('Passwords do not match');
        return;
    }

    try {
        const result = await registerUser({
            fullName,
            nickname,
            email,
            password
        });

        if (result.success) {
            alert('Registration successful! Please log in.');
            switchForm('login');
        } else {
            alert(result.message || 'Registration failed');
        }
    } catch (error) {
        console.error('Registration error:', error);
        alert('An error occurred during registration');
    }
}

/**
 * 驗證電子郵件格式
 * @param {string} email - 要驗證的電子郵件
 * @returns {boolean} - 郵件是否有效
 */
function validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}