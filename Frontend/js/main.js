document.addEventListener('DOMContentLoaded', function() {
    
    // 1. 檢查登入狀態
    checkAuthAndRenderHeader();

    // 2. 獲取核心元素
    const priceBtn = document.getElementById('priceSort');
    const allChips = document.querySelectorAll('.chip');

    // 3. 處理「一般分類」膠囊切換
    const normalChips = document.querySelectorAll('.chip:not(.price-sort)');
    normalChips.forEach(chip => {
        chip.addEventListener('click', function() {
            allChips.forEach(c => c.classList.remove('active'));
            this.classList.add('active');

            // 點擊分類時，把價格排序重置回「雙向箭頭」
            if (priceBtn) {
                priceBtn.setAttribute('data-order', 'none');
                const priceIcon = priceBtn.querySelector('i');
                if (priceIcon) {
                    priceIcon.className = 'fas fa-sort sort-icon'; 
                }
            }
            console.log('篩選：' + this.innerText);
        });
    });

    // 4. 處理「價格排序」膠囊切換 (精確修正點擊邏輯)
    if (priceBtn) {
        priceBtn.addEventListener('click', function() {
            const icon = this.querySelector('i'); // 直接抓按鈕內的圖示
            let currentOrder = this.getAttribute('data-order');

            // 樣式切換
            allChips.forEach(c => c.classList.remove('active'));
            this.classList.add('active');

            // 邏輯：升冪 (asc) 顯示向下箭頭，降冪 (desc) 顯示向上箭頭
            if (currentOrder === 'none' || currentOrder === 'desc') {
                // --- 狀態變更為：升冪 (低到高) ---
                this.setAttribute('data-order', 'asc');
                if (icon) {
                    icon.className = 'fas fa-caret-down sort-icon';
                }
                console.log('價格排序：低到高 (向下箭頭)');
            } else {
                // --- 狀態變更為：降冪 (高到低) ---
                this.setAttribute('data-order', 'desc');
                if (icon) {
                    icon.className = 'fas fa-caret-up sort-icon'; 
                }
                console.log('價格排序：高到低 (向上箭頭)');
            }
        });
    }
});

/* ========================================
   功能函式區
   ======================================== */

function checkAuthAndRenderHeader() {
    const authButtons = document.querySelector('.header-actions') || document.querySelector('.auth-buttons');
    if (!authButtons) return;

    const user = JSON.parse(localStorage.getItem('currentUser'));

    if (user) {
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