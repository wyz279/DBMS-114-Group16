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

// 控制膠囊 (Filter Chips) 的切換效果
document.addEventListener('DOMContentLoaded', function() {
    const chips = document.querySelectorAll('.chip');
    
    chips.forEach(chip => {
        chip.addEventListener('click', function() {
            // 找到同一個導覽列中的當前 active 按鈕
            const parent = this.parentElement;
            const currentActive = parent.querySelector('.active');
            
            // 移除舊的 active，幫點擊的加上 active
            if (currentActive) {
                currentActive.classList.remove('active');
            }
            this.classList.add('active');
            
            // 這裡未來可以加入篩選功能的代碼
            console.log('正在篩選：' + this.innerText);
        });
    });
});