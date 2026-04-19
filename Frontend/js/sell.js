document.addEventListener('DOMContentLoaded', function() {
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