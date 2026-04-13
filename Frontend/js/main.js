/* ========================================
   全局 JavaScript - 首頁互動邏輯
   ======================================== */

document.addEventListener('DOMContentLoaded', function() {
    initDrawer();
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