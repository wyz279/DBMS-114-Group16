/* ========================================
   全局 JavaScript - 首頁互動邏輯
   ======================================== */

document.addEventListener('DOMContentLoaded', function() {
    initDrawer();
    checkAuthAndRenderHeader();
});

/**
 * 初始化 Drawer 菜單
 */
function initDrawer() {
    const openBtn = document.getElementById('openDrawer');
    const closeBtn = document.getElementById('closeDrawer');
    const drawer = document.getElementById('drawer');
    const overlay = document.getElementById('overlay');

    if (!openBtn || !drawer) return;

    openBtn.addEventListener('click', () => {
        drawer.classList.add('active');
        overlay.classList.add('active');
    });

    if (closeBtn) {
        closeBtn.addEventListener('click', hideDrawer);
    }

    if (overlay) {
        overlay.addEventListener('click', hideDrawer);
    }

    function hideDrawer() {
        drawer.classList.remove('active');
        overlay.classList.remove('active');
    }
}

/**
 * 搜尋功能（預留）
 */
function handleSearch(query) {
    console.log('Searching for:', query);
    // TODO: 實現搜尋邏輯
}

/**
 * 商品卡片點擊事件
 */
function handleProductClick(productId) {
    console.log('Viewing product:', productId);
    // TODO: 導航到商品詳細頁面
}

function checkAuthAndRenderHeader() {
    const authButtons = document.querySelector('.auth-buttons');
    if (!authButtons) return;

    const user = JSON.parse(localStorage.getItem('currentUser'));

    if (user) {
        // 如果有登入，把原本的 Sign in 按鈕換成 頭像+訊息
        authButtons.innerHTML = `
            <div class="header-user-actions" style="display:flex; align-items:center; gap:15px;">
                <div class="msg-icon" onclick="alert('Open Chat List')" style="cursor:pointer; color:var(--primary-purple); font-size:20px;">
                    <i class="fas fa-comment-dots"></i>
                </div>
                <a href="profile.html" style="text-decoration:none;">
                    <div class="user-avatar" style="width:35px; height:35px; border-radius:50%; overflow:hidden; border:2px solid var(--primary-purple);">
                        <img src="${user.avatar}" style="width:100%; height:100%; object-fit:cover;">
                    </div>
                </a>
                <a href="sell.html" class="btn-sell">Sell & Share</a>
                <button onclick="logoutUser()" style="background:none; border:none; color:#999; cursor:pointer; font-size:12px;">Logout</button>
            </div>
        `;
    }
}

// 登出功能
function logoutUser() {
    localStorage.removeItem('currentUser');
    window.location.reload();
}