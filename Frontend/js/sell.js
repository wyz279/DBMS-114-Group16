document.addEventListener('DOMContentLoaded', function() {
    // 檢查登入狀態
    const user = JSON.parse(localStorage.getItem('currentUser'));
    if (!user) {
        document.getElementById('loginRequired').style.display = 'block';
        document.getElementById('sellContainer').style.display = 'none';
        return;
    }

    const sellForm = document.getElementById('sellForm');
    const uploadBox = document.getElementById('uploadBox');
    const fileInput = document.getElementById('fileInput');

    // 處理點擊上傳框
    if (uploadBox && fileInput) {
        uploadBox.addEventListener('click', () => {
            fileInput.click();
        });

        // 當檔案選擇改變時的邏輯（未來可以增加預覽圖片功能）
        fileInput.addEventListener('change', function() {
            if (this.files.length > 0) {
                const count = this.files.length;
                uploadBox.querySelector('span').textContent = `${count} image(s) selected`;
            }
        });
    }

    // 處理表單提交
    if (sellForm) {
        sellForm.addEventListener('submit', function(e) {
            e.preventDefault();

            // 這裡未來可以透過 FormData 收集資料並發送至後端
            // const formData = new FormData(sellForm);
            
            console.log("Form submitted!");
            alert('Your item has been submitted for review! 🚀');
            
            // 提交後清單重置或導回首頁
            // window.location.href = 'index.html';
        });
    }
});

function handleTypeChange() {
    const typeSelect = document.getElementById('listingType');
    if (!typeSelect) return;

    const type = typeSelect.value;
    const depositGroup = document.getElementById('depositGroup');
    const normalPriceInput = document.getElementById('normalPriceInput');
    const isoPriceInput = document.getElementById('isoPriceInput');
    const priceLabel = document.getElementById('priceLabel');
    const priceVal = document.getElementById('priceVal');

    // --- 預設狀態重置 ---
    depositGroup.style.display = 'none';
    normalPriceInput.style.display = 'block';
    isoPriceInput.style.display = 'none';
    priceLabel.innerText = 'Price (TWD)';
    priceVal.readOnly = false; // 預設可以輸入

    // --- 邏輯判斷 ---
    if (type === 'rent') {
        // 租借：顯示押金（因為它是獨立的 form-group，會自動換行對齊左側）
        depositGroup.style.display = 'block';
        priceLabel.innerText = 'Rent Fee (TWD)';
        
    } else if (type === 'iso_buy' || type === 'iso_rent') {
        // 徵求：切換為區間輸入
        normalPriceInput.style.display = 'none';
        isoPriceInput.style.display = 'flex';
        priceLabel.innerText = 'Budget Range (TWD)';
        
    } else if (type === 'giveaway') {
        // 贈送：強制 0 元且不可修改
        priceLabel.innerText = 'Price (Free)';
        priceVal.value = 0;
        priceVal.readOnly = true; // 強制不可修改，防止使用者亂填
        priceVal.style.backgroundColor = '#eee'; // 灰底表示禁用
    } else {
        // 回到一般買賣：移除禁用狀態
        priceVal.style.backgroundColor = '';
    }
}

// 頁面載入時先執行一次，確保正確顯示
document.addEventListener('DOMContentLoaded', handleTypeChange);