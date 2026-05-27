const BASE_URL = 'http://localhost:3000'; 

async function apiCall(endpoint, options = {}) {
    try {
        const response = await fetch(`${BASE_URL}${endpoint}`, options);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        return await response.json();
    } catch (error) {
        console.error(`API Error on ${endpoint}:`, error);
        throw error;
    }
}

// 商品管理
export const ItemAPI = {
    
    // 取得完整分類清單
    getCategories: () => apiCall('/items/categories'),

    getItemDetail: (id, type) => apiCall(`/items/detail?id=${id}&type=${type}`),

    // 首頁商品陳列與搜尋 (支援篩選)
    getDisplayItems: (params = {}) => {
        const queryString = new URLSearchParams(params).toString();
        const url = queryString ? `/items/display?${queryString}` : '/items/display';
        return apiCall(url);
    },

    // 取得特定使用者的商品清單
    getUserItems: async (userId) => {
        try {
            const response = await fetch(`${BASE_URL}/items?user_id=${userId}`);
            if (!response.ok) throw new Error('Network response was not ok');
            return await response.json();
        } catch (error) {
            console.error("Fetch user items failed:", error);
            return []; // 失敗時回傳空陣列避免前端報錯
        }
    },

    // 新增商品
    createItem: async (formData) => {
        const response = await fetch(`${BASE_URL}/items`, {
            method: 'POST',
            body: formData
        });
        return response.json();
    },

    // 修改商品內容
    updateItem: async (id, formData) => {
        const response = await fetch(`${BASE_URL}/items/${id}`, {
            method: 'PUT',
            body: formData
        });
        return response.json();
    },

    // 刪除商品
    deleteItem: (id, type) => {
        return apiCall(`/items/${id}?type=${type}`, { method: 'DELETE' });
    }
};