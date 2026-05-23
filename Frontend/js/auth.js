/* ========================================
   認證頁 JavaScript - 表單切換和驗證
   ======================================== */

document.addEventListener('DOMContentLoaded', function() {
    initAuthForms();
});

function initAuthForms() {
    const loginForm = document.getElementById('form-login');
    const signupForm = document.getElementById('form-signup');

    if (loginForm) loginForm.addEventListener('submit', handleLogin);
    if (signupForm) signupForm.addEventListener('submit', handleSignup);
}

window.switchForm = function(formName) {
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

async function handleLogin(event) {
    event.preventDefault();
    console.log("登入程序啟動...");

    const email = this.querySelector('input[type="email"]').value;
    const password = this.querySelector('input[type="password"]').value;

    try {
        const response = await fetch("http://localhost:3000/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            // 💡 核心修改：將鍵值改成 email，完美對齊後端的 req.body
            body: JSON.stringify({ email: email, password }) 
        });

        const data = await response.json();
        console.log("後端登入回應:", data);

        if (data.success) {
            localStorage.setItem("currentUser", JSON.stringify(data.user));
            alert("Welcome back, " + data.user.nickname + "!");
            window.location.href = "index.html";
        } else {
            alert("登入失敗：" + data.message);
        }
    } catch (error) {
        console.error("登入錯誤:", error);
        alert("連線伺服器失敗，請檢查後端是否開啟。");
    }
}

async function handleSignup(event) {
    event.preventDefault();
    console.log("註冊程序啟動...");

    const username = this.querySelector('input[placeholder^="Real Name"]').value;
    const nickname = this.querySelector('input[placeholder="How others see you"]').value;
    const email = this.querySelector('input[type="email"]').value;
    const password = document.getElementById('reg-pw').value;
    const passwordConfirm = document.getElementById('reg-pw-confirm').value;

    if (!username || !nickname || !email || !password) {
        alert('Please fill in all required fields');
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
            // 註冊時後端解開的是 campusEmail，這裡維持對齊
            body: JSON.stringify({
                username,
                nickname,
                campusEmail: email,
                password
            })
        });

        const data = await response.json();
        if (data.success) {
            alert("註冊成功！請使用剛才的帳密登入");
            window.switchForm("login");
        } else {
            alert("註冊失敗：" + data.message);
        }
    } catch (error) {
        console.error("註冊錯誤:", error);
        alert("連線伺服器失敗。");
    }
}