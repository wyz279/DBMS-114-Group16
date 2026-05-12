/* ========================================
   全站 JavaScript - 互動邏輯最終整合版
   ======================================== */

document.addEventListener('DOMContentLoaded', function() {
    
    // 1. 初始化檢查登入狀態並渲染 Header
    checkAuthAndRenderHeader();

    // 2. 處理 Hero Section 的 「Share Now」 按鈕跳轉邏輯 (新加入)
    const heroShareBtn = document.getElementById('heroShareBtn') || document.querySelector('.btn-share');
    if (heroShareBtn) {
        const user = JSON.parse(localStorage.getItem('currentUser'));
        // 如果已登入，連到 sell.html；否則連到 login_signup.html
        heroShareBtn.href = user ? 'sell.html' : 'login_signup.html';
    }

    // 3. 獲取所有需要的元素 (篩選標籤相關)
    const priceBtn = document.getElementById('priceSort');
    const allChips = document.querySelectorAll('.chip');
    const normalChips = document.querySelectorAll('.chip:not(.price-sort)');

    // 4. 處理「價格排序」膠囊的特殊邏輯
    if (priceBtn) {
        priceBtn.addEventListener('click', function() {
            const icon = this.querySelector('i');
            let currentOrder = this.getAttribute('data-order');

            allChips.forEach(c => c.classList.remove('active'));
            this.classList.add('active');

            if (currentOrder === 'none' || currentOrder === 'desc') {
                this.setAttribute('data-order', 'asc');
                if (icon) icon.className = 'fas fa-caret-down sort-icon';
                console.log('價格排序：從低到高');
            } else {
                this.setAttribute('data-order', 'desc');
                if (icon) icon.className = 'fas fa-caret-up sort-icon';
                console.log('價格排序：從高到低');
            }
        });
    }

    // 5. 處理「一般分類」膠囊的切換邏輯
    normalChips.forEach(chip => {
        chip.addEventListener('click', function() {
            const parent = this.parentElement;
            const currentActive = parent.querySelector('.active');
            if (currentActive) {
                currentActive.classList.remove('active');
            }
            this.classList.add('active');

            if (priceBtn) {
                priceBtn.setAttribute('data-order', 'none');
                const priceIcon = priceBtn.querySelector('i');
                if (priceIcon) priceIcon.className = 'fas fa-sort sort-icon';
            }
        });
    });
});

/* ========================================
   功能函式定義區
   ======================================== */

function checkAuthAndRenderHeader() {
    const authButtons = document.getElementById('header-auth-area') || document.querySelector('.header-actions');
    if (!authButtons) return;

    const user = JSON.parse(localStorage.getItem('currentUser'));

    if (user) {
        // 如果有登入，更新 Header 內容
        authButtons.innerHTML = `
            <div class="header-user-actions" style="display:flex; align-items:center; gap:15px;">
                <div class="msg-icon" onclick="alert('Open Chat List')" style="cursor:pointer; color:var(--primary-purple); font-size:20px;">
                    <i class="fas fa-comment-dots"></i>
                </div>
                <a href="profile.html" style="text-decoration:none;">
                    <div class="user-avatar" style="width:35px; height:35px; border-radius:50%; overflow:hidden; border:2px solid var(--primary-purple);">
                        <img src="${user.avatar || 'https://via.placeholder.com/35'}" style="width:100%; height:100%; object-fit:cover;">
                    </div>
                </a>
                <a href="sell.html" class="btn-sell">Sell & Share</a>
                <button onclick="logoutUser()" style="background:none; border:none; color:#999; cursor:pointer; font-size:12px;">Logout</button>
            </div>
        `;
    }
}

function logoutUser() {
    localStorage.removeItem('currentUser');
    window.location.reload();
}