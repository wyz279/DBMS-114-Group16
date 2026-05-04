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
    console.log("switchForm 被呼叫，參數:", formName);
    const loginForm = document.getElementById('form-login');
    const signupForm = document.getElementById('form-signup');
    const tabLogin = document.getElementById('tab-login');
    const tabSignup = document.getElementById('tab-signup');

    if (formName === 'login') {
        console.log("切換到登入表單");
        loginForm?.classList.add('active');
        signupForm?.classList.remove('active');
        tabLogin?.classList.add('active');
        tabSignup?.classList.remove('active');
    } else {
        console.log("切換到註冊表單");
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
    const response = await fetch("http://localhost:3000/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campusEmail: email, password })
    });

    const data = await response.json();
    console.log("後端回應:", data);

    if (data.success) {
        localStorage.setItem("currentUser", JSON.stringify(data.user));
        alert("Welcome back, " + data.user.nickname + "!");
        window.location.href = "index.html";
    } else {
        alert("登入失敗：" + data.message);
    }
} catch (error) {
    console.error("登入錯誤:", error);
    alert("伺服器錯誤");
}
}
/**
 * 處理註冊表單提交
 * @param {Event} event - 表單提交事件
 */
async function handleSignup(event) {
    event.preventDefault();

    const username = this.querySelector('input[type="text"]').value;
    const nickname = this.querySelectorAll('input[type="text"]')[1].value;
    const email = this.querySelector('input[type="email"]').value;
    const password = document.getElementById('reg-pw').value;
    const passwordConfirm = document.getElementById('reg-pw-confirm').value;

    console.log("送出的 JSON:", {
        username,
        nickname,
        campusEmail: email,
        password
    });

    // 驗證
    if (!username || !nickname || !email) {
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
    const response = await fetch("http://localhost:3000/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            username,
            nickname,
            campusEmail: email, // 注意這裡要用 campusEmail
            password
        })
    });

    console.log("response 狀態:", response.status);
    const data = await response.json();
    console.log("後端回應:", data);

    if (data.success) {
        console.log("成功分支被觸發，後端回應:", data);
        alert("註冊成功！請登入");
        switchForm("login");
    } else {
        console.log("失敗分支被觸發，後端回應:", data);
        alert("註冊失敗：" + data.message);
    }
} catch (error) {
    console.error("註冊錯誤:", error);
    alert("伺服器錯誤");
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