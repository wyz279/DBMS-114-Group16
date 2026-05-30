const BASE_URL    = 'http://localhost:3000';
const urlParams   = new URLSearchParams(window.location.search);
const ITEM_ID     = urlParams.get('id');
const ITEM_TYPE   = urlParams.get('type');
const currentUser = JSON.parse(localStorage.getItem('currentUser')) || {};
const USER_ID     = currentUser.user_id || currentUser.id;
const TOKEN       = localStorage.getItem('jwtToken');

const PRICE_CONFIG = {
    sale:        [{ id: 'price',          label: 'Price (TWD)',          placeholder: '0 for giveaway' }],
    rent:        [{ id: 'daily_rent',     label: 'Daily Rent (TWD)',     placeholder: 'e.g. 50' },
                  { id: 'deposit',        label: 'Deposit (TWD)',        placeholder: 'e.g. 500' }],
    wanted:      [{ id: 'price_min',      label: 'Budget Min (TWD)',     placeholder: 'e.g. 100' },
                  { id: 'price_max',      label: 'Budget Max (TWD)',     placeholder: 'e.g. 500' }],
    wanted_rent: [{ id: 'daily_rent_min', label: 'Daily Rent Min (TWD)', placeholder: 'e.g. 30' },
                  { id: 'daily_rent_max', label: 'Daily Rent Max (TWD)', placeholder: 'e.g. 80' },
                  { id: 'deposit_min',    label: 'Deposit Min (TWD)',    placeholder: 'e.g. 200' },
                  { id: 'deposit_max',    label: 'Deposit Max (TWD)',    placeholder: 'e.g. 1000' }]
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

let existingImages = [];   
let newFiles       = [];  

document.addEventListener('DOMContentLoaded', async () => {
    if (!USER_ID || !TOKEN) {
        alert('Please log in first.');
        return (window.location.href = 'auth.html');
    }
    if (!ITEM_ID || !ITEM_TYPE) {
        alert('Invalid item link.');
        return (window.location.href = 'profile.html');
    }

    renderTypeBadge();
    renderPriceFields();
    await Promise.all([loadCategories(), loadItemData()]);

    document.getElementById('editForm').addEventListener('submit', handleSave);
    document.getElementById('deleteBtn').addEventListener('click', handleDelete);

    document.getElementById('uploadBox').addEventListener('click', openFilePicker);

    document.getElementById('imagePreviewContainer').addEventListener('click', e => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const idx = parseInt(btn.dataset.idx, 10);
        if (btn.dataset.action === 'remove-existing') {
            existingImages[idx].toDelete = true;
        } else if (btn.dataset.action === 'remove-new') {
            newFiles.splice(idx, 1);
        }
        renderImages();
    });
});


function openFilePicker() {
    const activeCount = existingImages.filter(i => !i.toDelete).length + newFiles.length;
    const remaining   = 5 - activeCount;
    if (remaining <= 0) {
        alert('Maximum 5 images reached. Remove one to add more.');
        return;
    }
    const input = document.createElement('input');
    input.type     = 'file';
    input.multiple = true;
    input.accept   = 'image/*';
    input.style.cssText = 'position:fixed;top:-9999px;left:-9999px;';
    document.body.appendChild(input);
    input.addEventListener('change', () => {
        const selected = Array.from(input.files); 
        const toAdd    = selected.slice(0, remaining);
        if (selected.length > remaining) {
            alert(`Maximum 5 images total. Only ${remaining} more image(s) were added.`);
        }
        newFiles.push(...toAdd);
        document.body.removeChild(input);          
        renderImages();
    });
    input.click();
}

function renderTypeBadge() {
    const cfg   = TYPE_DISPLAY[ITEM_TYPE] || { label: ITEM_TYPE.toUpperCase(), color: '#888' };
    const badge = document.getElementById('typeBadge');
    badge.textContent      = cfg.label;
    badge.style.background = cfg.color;
}

function renderPriceFields() {
    const container = document.getElementById('priceFields');
    const fields    = PRICE_CONFIG[ITEM_TYPE] || [];
    container.innerHTML = fields.map(f => `
        <div class="form-group ${fields.length === 1 ? 'full-width' : ''}">
            <label>${f.label}</label>
            <input type="number" id="${f.id}" placeholder="${f.placeholder}" min="0" step="1" required>
        </div>
    `).join('');

    if (ITEM_TYPE === 'sale' || ITEM_TYPE === 'rent') {
        document.getElementById('statusRow').style.display = '';
        if (ITEM_TYPE === 'rent') {
            const select = document.getElementById('statusSelect');
            const opt    = document.createElement('option');
            opt.value    = 'Renting';
            opt.textContent = 'Renting';
            select.insertBefore(opt, select.options[1]);
        }
    }
}

// ── Categories 
async function loadCategories() {
    const select = document.getElementById('categorySelect');
    try {
        const res  = await fetch(`${BASE_URL}/items/categories`);
        const data = await res.json();
        const parents  = data.filter(c => c.parent_id === null);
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
                const opt       = document.createElement('option');
                opt.value       = child.category_id;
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

// ── Load item data 
async function loadItemData() {
    try {
        const res   = await fetch(`${BASE_URL}/items?user_id=${USER_ID}`, {
            headers: { 'Authorization': `jwt ${TOKEN}` }
        });
        const items = await res.json();
        const item  = items.find(
            i => String(i.item_id) === String(ITEM_ID) && i.item_type === ITEM_TYPE
        );
        if (!item) {
            alert('Item not found. Redirecting to profile.');
            return (window.location.href = 'profile.html');
        }

        document.getElementById('titleInput').value     = item.title       || '';
        document.getElementById('descInput').value      = item.description || '';
        document.getElementById('categorySelect').value = item.category_id || '';

        const statusEl = document.getElementById('statusSelect');
        if (statusEl) {
            const raw  = (item.status || 'Open').toLowerCase();
            statusEl.value = raw.charAt(0).toUpperCase() + raw.slice(1);
        }

        const pVals = [item.p1, item.p2, item.p3, item.p4];
        (P_KEYS[ITEM_TYPE] || []).forEach((key, idx) => {
            const el = document.getElementById(key);
            if (el && pVals[idx] != null) el.value = pVals[idx];
        });

        existingImages = (item.images || []).map(img => ({
            filename: img.replace('items/', ''),
            toDelete: false
        }));
        newFiles = [];
        renderImages();
    } catch (e) {
        console.error('Failed to load item data:', e);
        alert('Failed to load item data. Please try again.');
    }
}

// ── Image thumbnails 
function renderImages() {
    const container = document.getElementById('imagePreviewContainer');
    container.innerHTML = '';

    const activeExisting = existingImages.filter(img => !img.toDelete);
    if (activeExisting.length === 0 && newFiles.length === 0) {
        container.innerHTML = '<span style="font-size:13px;color:#aaa;">No images yet.</span>';
        return;
    }

    const removeBtn = (action, idx) => `
        <button type="button" data-action="${action}" data-idx="${idx}"
            style="position:absolute;top:-7px;right:-7px;width:20px;height:20px;
                   border-radius:50%;background:#e74c3c;color:white;border:none;
                   cursor:pointer;font-size:14px;line-height:1;
                   display:flex;align-items:center;justify-content:center;
                   box-shadow:0 1px 4px rgba(0,0,0,0.25);">×</button>`;

    existingImages.forEach((img, idx) => {
        if (img.toDelete) return;
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:relative;display:inline-block;';
        wrap.innerHTML = `
            <img src="${BASE_URL}/uploads/${img.filename}"
                 style="width:80px;height:80px;object-fit:cover;border-radius:8px;border:1px solid #ddd;"
                 onerror="this.src='https://via.placeholder.com/80?text=?'">
            ${removeBtn('remove-existing', idx)}`;
        container.appendChild(wrap);
    });

    newFiles.forEach((file, idx) => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:relative;display:inline-block;';
        wrap.innerHTML = `
            <img src="${URL.createObjectURL(file)}"
                 style="width:80px;height:80px;object-fit:cover;border-radius:8px;
                        border:2px solid var(--primary-purple);">
            ${removeBtn('remove-new', idx)}`;
        container.appendChild(wrap);
    });
}

// ── Save 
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
    if (statusEl && (ITEM_TYPE === 'sale' || ITEM_TYPE === 'rent')) {
        formData.append('status', statusEl.value);
    }

    (P_KEYS[ITEM_TYPE] || []).forEach(key => {
        const el = document.getElementById(key);
        if (el) formData.append(key, el.value);
    });

    formData.append('manage_images', '1');
    existingImages.filter(img => !img.toDelete).forEach(img =>
        formData.append('keep_images', img.filename)
    );
    newFiles.forEach(f => formData.append('images', f));

    try {
        const res    = await fetch(`${BASE_URL}/items/${ITEM_ID}`, {
            method:  'PUT',
            headers: { 'Authorization': `jwt ${TOKEN}` },
            body:    formData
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

// ── Delete 
async function handleDelete() {
    const title = document.getElementById('titleInput').value || 'this item';
    if (!confirm(`Delete "${title}"?\n\nThis cannot be undone.`)) return;

    const btn = document.getElementById('deleteBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin" style="margin-right:8px;"></i>Deleting...';

    try {
        const res    = await fetch(`${BASE_URL}/items/${ITEM_ID}?type=${ITEM_TYPE}`, {
            method:  'DELETE',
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