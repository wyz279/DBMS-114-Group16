const BASE_URL = 'http://localhost:3000';
const urlParams = new URLSearchParams(window.location.search);
const ITEM_ID  = urlParams.get('id');
const ITEM_TYPE = urlParams.get('type');
const currentUser = JSON.parse(localStorage.getItem('currentUser')) || {};
const USER_ID = currentUser.user_id || currentUser.id;
const TOKEN   = localStorage.getItem('jwtToken');

const PRICE_CONFIG = {
    sale: [
        { id: 'price',          label: 'Price (TWD)',          placeholder: '0 for giveaway' }
    ],
    rent: [
        { id: 'daily_rent',     label: 'Daily Rent (TWD)',     placeholder: 'e.g. 50' },
        { id: 'deposit',        label: 'Deposit (TWD)',        placeholder: 'e.g. 500' }
    ],
    wanted: [
        { id: 'price_min',      label: 'Budget Min (TWD)',     placeholder: 'e.g. 100' },
        { id: 'price_max',      label: 'Budget Max (TWD)',     placeholder: 'e.g. 500' }
    ],
    wanted_rent: [
        { id: 'daily_rent_min', label: 'Daily Rent Min (TWD)', placeholder: 'e.g. 30' },
        { id: 'daily_rent_max', label: 'Daily Rent Max (TWD)', placeholder: 'e.g. 80' },
        { id: 'deposit_min',    label: 'Deposit Min (TWD)',    placeholder: 'e.g. 200' },
        { id: 'deposit_max',    label: 'Deposit Max (TWD)',    placeholder: 'e.g. 1000' }
    ]
};

const P_KEYS = {
    sale:        ['price'],
    rent:        ['daily_rent', 'deposit'],
    wanted:      ['price_min', 'price_max'],
    wanted_rent: ['daily_rent_min', 'daily_rent_max', 'deposit_min', 'deposit_max']
};

const TYPE_DISPLAY = {
    sale:        { label: 'FOR SALE',     color: '#8367C7' },
    rent:        { label: 'RENT',         color: '#2A9D95' },
    wanted:      { label: 'BUY REQUEST',  color: '#5B6BCB' },
    wanted_rent: { label: 'RENT REQUEST', color: '#f78596' }
};

// ─── 初始化 ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
    if (!USER_ID || !TOKEN) {
        alert('Please log in first.');
        return window.location.href = 'auth.html';
    }
    if (!ITEM_ID || !ITEM_TYPE) {
        alert('Invalid item link.');
        return window.location.href = 'profile.html';
    }

    renderTypeBadge();
    renderPriceFields();

    await Promise.all([loadCategories(), loadItemData()]);

    document.getElementById('editForm').addEventListener('submit', handleSave);
    document.getElementById('deleteBtn').addEventListener('click', handleDelete);
    document.getElementById('uploadBox').addEventListener('click', () =>
        document.getElementById('fileInput').click()
    );
    document.getElementById('fileInput').addEventListener('change', handleFilePreview);
});

// ─── 顯示類型 Badge ────────────────────────────────────────
function renderTypeBadge() {
    const cfg = TYPE_DISPLAY[ITEM_TYPE] || { label: ITEM_TYPE.toUpperCase(), color: '#888' };
    const badge = document.getElementById('typeBadge');
    badge.textContent = cfg.label;
    badge.style.background = cfg.color;
}

// ─── 動態產生價格欄位 ──────────────────────────────────────
function renderPriceFields() {
    const container = document.getElementById('priceFields');
    const fields = PRICE_CONFIG[ITEM_TYPE] || [];
    const isSingle = fields.length === 1;

    container.innerHTML = fields.map(f => `
        <div class="form-group ${isSingle ? 'full-width' : ''}">
            <label>${f.label}</label>
            <input type="number" id="${f.id}" placeholder="${f.placeholder}" min="0" required>
        </div>
    `).join('');

    // sale / rent 才顯示 Status 欄位
    if (ITEM_TYPE === 'sale' || ITEM_TYPE === 'rent') {
        document.getElementById('statusRow').style.display = '';
    }
}

// ─── 載入分類下拉選單 ──────────────────────────────────────
async function loadCategories() {
    const select = document.getElementById('categorySelect');
    try {
        const res  = await fetch(`${BASE_URL}/items/categories`);
        const data = await res.json();

        const parents = data.filter(c => c.parent_id === null);
        const childMap = {};
        data.forEach(c => {
            if (c.parent_id !== null) {
                if (!childMap[c.parent_id]) childMap[c.parent_id] = [];
                childMap[c.parent_id].push(c);
            }
        });

        select.innerHTML = '<option value="">Select Category</option>';
        parents.forEach(parent => {
            const group = document.createElement('optgroup');
            group.label = parent.category_name;
            (childMap[parent.category_id] || []).forEach(child => {
                const opt = document.createElement('option');
                opt.value = child.category_id;
                opt.textContent = child.category_name;
                group.appendChild(opt);
            });
            select.appendChild(group);
        });
    } catch (e) {
        console.error('Failed to load categories:', e);
        select.innerHTML = '<option value="">Failed to load</option>';
    }
}

// ─── 載入商品資料並預填表單 ────────────────────────────────
async function loadItemData() {
    try {
        const res = await fetch(`${BASE_URL}/items?user_id=${USER_ID}`, {
            headers: { 'Authorization': `jwt ${TOKEN}` }
        });
        const items = await res.json();

        const item = items.find(
            i => String(i.item_id) === String(ITEM_ID) && i.item_type === ITEM_TYPE
        );
        if (!item) {
            alert('Item not found. Redirecting to profile.');
            return window.location.href = 'profile.html';
        }

        document.getElementById('titleInput').value   = item.title       || '';
        document.getElementById('descInput').value    = item.description || '';
        document.getElementById('categorySelect').value = item.category_id || '';

        const statusEl = document.getElementById('statusSelect');
        if (statusEl) statusEl.value = item.status || 'Open';

        const pVals = [item.p1, item.p2, item.p3, item.p4];
        (P_KEYS[ITEM_TYPE] || []).forEach((key, idx) => {
            const el = document.getElementById(key);
            if (el && pVals[idx] != null) el.value = pVals[idx];
        });

        // 顯示現有圖片
        if (item.images && item.images.length > 0) {
            const container = document.getElementById('imagePreviewContainer');
            container.innerHTML = item.images.map(img => {
                const filename = img.replace('items/', '');
                return `<img src="${BASE_URL}/uploads/${filename}" alt="item image">`;
            }).join('');
            document.getElementById('currentImagesNote').style.display = '';
        }

    } catch (e) {
        console.error('Failed to load item data:', e);
        alert('Failed to load item data. Please try again.');
    }
}

// ─── 新圖片選擇後預覽 ──────────────────────────────────────
function handleFilePreview(e) {
    const files = Array.from(e.target.files);
    const container = document.getElementById('newImagePreviewContainer');
    container.innerHTML = files.map(f =>
        `<img src="${URL.createObjectURL(f)}" alt="preview">`
    ).join('');
    document.getElementById('newImagesNote').style.display = files.length > 0 ? '' : 'none';
}

// ─── 儲存修改 (PUT /items/:id) ─────────────────────────────
async function handleSave(e) {
    e.preventDefault();
    const btn = document.getElementById('saveBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin" style="margin-right:8px;"></i>Saving...';

    const formData = new FormData();
    formData.append('item_type',   ITEM_TYPE);
    formData.append('user_id',     USER_ID);
    formData.append('title',       document.getElementById('titleInput').value.trim());
    formData.append('category_id', document.getElementById('categorySelect').value || '');
    formData.append('description', document.getElementById('descInput').value.trim());

    const statusEl = document.getElementById('statusSelect');
    if (statusEl) formData.append('status', statusEl.value);

    (P_KEYS[ITEM_TYPE] || []).forEach(key => {
        const el = document.getElementById(key);
        if (el) formData.append(key, el.value);
    });

    // 有新圖片才附上（不附則後端保留舊圖）
    const fileInput = document.getElementById('fileInput');
    Array.from(fileInput.files).forEach(f => formData.append('images', f));

    try {
        const res = await fetch(`${BASE_URL}/items/${ITEM_ID}`, {
            method: 'PUT',
            headers: { 'Authorization': `jwt ${TOKEN}` },
            body: formData
        });
        const result = await res.json();

        if (result.success) {
            alert('Item updated successfully!');
            window.location.href = 'profile.html';
        } else {
            alert('Update failed: ' + (result.error || result.message || 'Unknown error'));
        }
    } catch (err) {
        console.error('Update error:', err);
        alert('Update failed. Please check your connection.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-save" style="margin-right:8px;"></i>Save Changes';
    }
}

// ─── 刪除商品 ─────────────────
async function handleDelete() {
    const title = document.getElementById('titleInput').value || 'this item';
    if (!confirm(`Delete "${title}"?\n\nThis cannot be undone.`)) return;

    const btn = document.getElementById('deleteBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin" style="margin-right:8px;"></i>Deleting...';

    try {
        const res = await fetch(`${BASE_URL}/items/${ITEM_ID}?type=${ITEM_TYPE}`, {
            method: 'DELETE',
            headers: { 'Authorization': `jwt ${TOKEN}` }
        });
        const result = await res.json();

        if (result.success) {
            alert('Item deleted successfully.');
            window.location.href = 'profile.html';
        } else {
            alert('Delete failed: ' + (result.error || result.message || 'Unknown error'));
        }
    } catch (err) {
        console.error('Delete error:', err);
        alert('Delete failed. Please check your connection.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-trash-alt" style="margin-right:8px;"></i>Delete This Item';
    }
}