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
    const authArea = document.querySelector('.header-actions');
    if (!authArea) return;

    const user = JSON.parse(localStorage.getItem('currentUser'));

    if (user) {
        authArea.innerHTML = `
            <div class="msg-dropdown-container" style="position: relative;">
                <div class="icon-btn" onclick="toggleMsgDropdown(event)">
                    <i class="fas fa-comment-dots"></i>
                    <span class="notification-badge" style="top:-2px; right:-5px;">3</span>
                </div>
                <div class="msg-dropdown" id="msgDropdown">
                    <div style="padding:12px; font-weight:900; border-bottom:1px solid #f5f5f5; font-size:14px;">Messages</div>
                    <div class="msg-item" onclick="openMiniChat('小明')" style="display:flex; align-items:center; padding:10px; gap:10px; cursor:pointer;">
                        <img src="https://via.placeholder.com/35" style="width:35px; height:35px; border-radius:50%;">
                        <div style="flex:1;"><strong style="font-size:13px;">小明</strong><p style="font-size:11px; color:#888; margin:0;">這本微積分還在嗎？</p></div>
                    </div>
                    <a href="profile.html?tab=chat" style="display:block; text-align:center; padding:10px; color:var(--primary-purple); text-decoration:none; font-size:12px; font-weight:700;">View all</a>
                </div>
            </div>

            <a href="profile.html" class="avatar-circle">
                <img src="${user.avatar || 'https://via.placeholder.com/40'}" alt="Profile">
            </a>

            <a href="sell.html" class="btn-sell">Sell & Share</a>
            <a href="#" onclick="logoutUser()" class="logout-link">Log out</a>
        `;
    }
}

// 切換訊息下拉選單
function toggleMsgDropdown(event) {
    event.stopPropagation();
    const dropdown = document.getElementById('msgDropdown');
    dropdown.classList.toggle('show');
}

// 點擊頁面其他地方關閉下拉選單
window.onclick = function() {
    document.getElementById('msgDropdown').classList.remove('show');
}

// 開啟右下角小聊天窗
function openMiniChat(name) {
    const chatBox = document.getElementById('miniChat');
    const targetName = document.getElementById('chatTargetName');
    
    targetName.innerText = `Chat with ${name}`;
    chatBox.style.display = 'flex';
    
    // 關閉下拉選單
    document.getElementById('msgDropdown').classList.remove('show');
}

function closeMiniChat() {
    document.getElementById('miniChat').style.display = 'none';
}

// 簡單的傳送訊息功能 (模擬)
function sendMessage() {
    const input = document.getElementById('chatInput');
    const body = document.getElementById('chatBody');
    
    if (input.value.trim() !== "") {
        const newMsg = document.createElement('div');
        newMsg.className = 'msg-sent';
        newMsg.innerText = input.value;
        body.appendChild(newMsg);
        
        input.value = "";
        body.scrollTop = body.scrollHeight; // 滾動到底部
    }
}

// 登出功能
function logoutUser() {
    if(confirm("Are you sure you want to log out?")) {
        // 1. 清除登入狀態
        localStorage.removeItem('currentUser');
        
        // 2. 修正導向路徑：確保檔名與你的實際檔案 login_signup.html 一致
        window.location.href = "login_signup.html"; 
    }
}

// 點擊訊息：關閉下拉選單 + 打開小聊天框
function openDirectChat(name, lastMsg) {
    // 1. 關閉下拉選單
    document.getElementById('msgDropdown').classList.remove('show');
    
    // 2. 顯示小聊天框 (HTML 已預留在 header)
    const miniChat = document.getElementById('miniChat');
    document.getElementById('chatTargetName').innerText = `Chat with ${name}`;
    miniChat.style.display = 'flex';
}

// 點擊頁面其他地方關閉下拉選單
window.onclick = function(event) {
    if (!event.target.matches('.icon-btn, .icon-btn *')) {
        const dropdown = document.getElementById('msgDropdown');
        if (dropdown && dropdown.classList.contains('show')) {
            dropdown.classList.remove('show');
        }
    }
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

// 初始化
document.addEventListener('DOMContentLoaded', checkAuthAndRenderHeader);