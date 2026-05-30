import { ItemAPI } from './api.js';

const BASE_BACKEND = 'http://localhost:3000';

export function getItemLabel(item) {
    if (item.item_type === 'sale') {
        return Number(item.p1) === 0
            ? { label: 'GIVEAWAY', cssClass: 'giveaway' }
            : { label: 'BUY', cssClass: 'buy' };
    }
    if (item.item_type === 'rent')        return { label: 'RENT', cssClass: 'rent' };
    if (item.item_type === 'wanted')      return { label: 'BUY REQUEST', cssClass: 'buy-request' };
    if (item.item_type === 'wanted_rent') return { label: 'RENT REQUEST', cssClass: 'rent-request' };
    return { label: item.item_type.toUpperCase(), cssClass: item.item_type };
}

export function getPriceText(item) {
    if (item.item_type === 'sale')        return Number(item.p1) === 0 ? 'FREE' : `$${item.p1}`;
    if (item.item_type === 'rent')        return `$${item.p1} / day`;
    if (item.item_type === 'wanted')      return `$${item.p1} - $${item.p2}`;
    if (item.item_type === 'wanted_rent') return `$${item.p1} - $${item.p2} / day`;
    return `$${item.p1}`;
}

export function buildProductCard(item) {
    const imageUrl = (item.images && item.images.length > 0)
        ? `${BASE_BACKEND}/uploads/${item.images[0]}`
        : 'https://via.placeholder.com/300x300?text=CampuShare';

    const { label, cssClass } = getItemLabel(item);
    const priceText = getPriceText(item);

    return `
        <a href="item_detail.html?id=${item.item_id}&type=${item.item_type}" class="product-card" style="text-decoration:none; color:inherit;">
            <div class="product-image" style="background-image:url('${imageUrl}'); background-size:cover; background-position:center; background-color:#f5f5f7;">
                <span class="type-tag ${cssClass}">${label}</span>
            </div>
            <div class="product-name" style="font-weight:700; margin-top:10px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${item.title}
            </div>
            <div class="product-price" style="color:var(--primary-purple); font-weight:900; margin-top:4px;">
                ${priceText}
            </div>
        </a>
    `;
}

export function buildISOCard(item) {
    const isWanted = item.item_type === 'wanted';
    const cardClass = isWanted ? 'buy' : 'rent';
    const tagLabel = isWanted ? 'BUY REQUEST' : 'RENT REQUEST';
    const budgetText = isWanted
        ? `TWD ${item.p1} - ${item.p2}`
        : `TWD ${item.p1} - ${item.p2} / day`;

    return `
        <a href="item_detail.html?id=${item.item_id}&type=${item.item_type}" class="iso-post-card ${cardClass}">
            <div class="card-tag">${tagLabel}</div>
            <h2 class="item-name">${item.title}</h2>
            <div class="budget-info">
                <span class="label">Budget:</span>
                <span class="price-range">${budgetText}</span>
            </div>
        </a>
    `;
}

export function shuffleArray(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export function clearCategoryChips() {
    document.querySelectorAll('.category-parent, .category-child').forEach(c => {
        c.classList.remove('active', 'expanded');
    });
    const subBar = document.getElementById('subcategoryBar');
    if (subBar) { subBar.innerHTML = ''; subBar.classList.remove('visible'); }
}

export async function initCategoryFilter(onSelect) {
    const parentContainer = document.getElementById('parentChips');
    const subBar = document.getElementById('subcategoryBar');
    if (!parentContainer) return;

    let categories;
    try {
        categories = await ItemAPI.getCategories();
    } catch {
        return;
    }

    const parents = categories.filter(c => c.parent_id === null);
    const childrenMap = {};
    categories.forEach(c => {
        if (c.parent_id !== null) {
            if (!childrenMap[c.parent_id]) childrenMap[c.parent_id] = [];
            childrenMap[c.parent_id].push(c);
        }
    });

    let expandedParentId = null;

    parents.forEach(parent => {
        const btn = document.createElement('button');
        btn.className = 'chip category-parent';
        btn.textContent = parent.category_name;

        btn.addEventListener('click', function() {
            const wasExpanded = expandedParentId === parent.category_id;

            document.querySelectorAll('.category-parent').forEach(c => c.classList.remove('active', 'expanded'));
            if (subBar) { subBar.innerHTML = ''; subBar.classList.remove('visible'); }
            expandedParentId = null;

            if (wasExpanded) {
                onSelect(null);
                return;
            }

            this.classList.add('active', 'expanded');
            expandedParentId = parent.category_id;

            const children = childrenMap[parent.category_id] || [];
            if (children.length > 0 && subBar) {
                children.forEach(child => {
                    const childBtn = document.createElement('button');
                    childBtn.className = 'chip category-child';
                    childBtn.textContent = child.category_name;
                    childBtn.addEventListener('click', function() {
                        document.querySelectorAll('.category-child').forEach(c => c.classList.remove('active'));
                        this.classList.add('active');
                        onSelect(child.category_id);
                    });
                    subBar.appendChild(childBtn);
                });
                subBar.classList.add('visible');
            }

            onSelect(parent.category_id);
        });

        parentContainer.appendChild(btn);
    });
}