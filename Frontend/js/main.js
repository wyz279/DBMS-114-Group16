document.addEventListener('DOMContentLoaded', function() {
    // 1. 執行登入狀態檢查 (這會決定 Header 長怎樣)
    checkAuthAndRenderHeader();

    // 2. 原有的分類與排序邏輯
    const priceBtn = document.getElementById('priceSort');
    const allChips = document.querySelectorAll('.chip');

    if (priceBtn) {
        priceBtn.addEventListener('click', function() {
            const icon = this.querySelector('i');
            let currentOrder = this.getAttribute('data-order');
            allChips.forEach(c => c.classList.remove('active'));
            this.classList.add('active');

            if (currentOrder === 'none' || currentOrder === 'desc') {
                this.setAttribute('data-order', 'asc');
                if (icon) icon.className = 'fas fa-caret-down sort-icon';
            } else {
                this.setAttribute('data-order', 'desc');
                if (icon) icon.className = 'fas fa-caret-up sort-icon';
            }
        });
    }
});

/* ========================================
   功能函式區
   ======================================== */

// 檢查登入並渲染 Header
function checkAuthAndRenderHeader() {
    const authArea = document.getElementById('header-auth-area');
    if (!authArea) return;

    const user = JSON.parse(localStorage.getItem('currentUser'));

    if (user) {
        // --- 登入後的 HTML：顯示聊天圖示、下拉選單、頭像 ---
        authArea.innerHTML = `
            <div class="msg-dropdown-container" style="position:relative;">
                <div class="icon-btn" onclick="toggleDropdown(event)">
                    <i class="fas fa-comment-dots" style="font-size:20px; color:var(--primary-purple); cursor:pointer;"></i>
                    <span class="notification-badge">3</span>
                </div>
                <div class="msg-dropdown" id="msgDropdown" style="display:none;">
                    <h4 style="margin-bottom:10px;">Recent Messages</h4>
                    <div class="msg-item" onclick="openMiniChat('小明')">
                        <div class="user-avatar-s"></div>
                        <div class="msg-info"><strong>小明</strong><p>這本微積分還在嗎？</p></div>
                    </div>
                    <div class="msg-item" onclick="openMiniChat('小華')">
                        <div class="user-avatar-s"></div>
                        <div class="msg-info"><strong>小華</strong><p>謝謝，明天面交！</p></div>
                    </div>
                    <a href="profile.html?tab=chat" class="view-all-msg">View all in Profile</a>
                </div>
            </div>

            <a href="profile.html" class="user-profile-btn">
                <div class="avatar-circle">
                    <img src="${user.avatar || 'https://via.placeholder.com/40'}" alt="Profile">
                </div>
            </a>
            <a href="sell.html" class="btn-sell">Sell & Share</a>
            <button onclick="logoutUser()" style="background:none; border:none; color:#999; cursor:pointer; font-size:12px; margin-left:10px;">Logout</button>
        `;
    }
}

// 登出
function logoutUser() {
    localStorage.removeItem('currentUser');
    window.location.reload();
}

// 切換訊息下拉選單
function toggleDropdown(e) {
    e.stopPropagation();
    const dropdown = document.getElementById('msgDropdown');
    dropdown.style.display = (dropdown.style.display === 'none') ? 'block' : 'none';
}

// 點擊頁面其他地方關閉下拉選單
window.onclick = function() {
    const dropdown = document.getElementById('msgDropdown');
    if (dropdown) dropdown.style.display = 'none';
}

// 開啟右下角小聊天視窗
function openMiniChat(name) {
    const miniChat = document.getElementById('miniChat');
    document.getElementById('chatTargetName').innerText = `Chat with ${name}`;
    miniChat.style.display = 'flex';
}

function closeMiniChat() {
    document.getElementById('miniChat').style.display = 'none';
}