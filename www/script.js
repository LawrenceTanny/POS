let activeDB = null;
let currentSelection = { category: null, material: null, type: null, size: null };
const state = { items: [] };

// --- 1. GITHUB AUTO-UPDATER ---
async function checkForUpdates() {
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) return;
    const { App, Browser } = Capacitor.Plugins;
    try {
        const info = await App.getInfo();
        const currentVersion = info.version; 
        const response = await fetch('https://api.github.com/repos/LawrenceTanny/POS/releases/latest');
        const release = await response.json();
        const latestVersion = release.tag_name.replace('v', '');
        
        if (latestVersion > currentVersion) {
            const wantsUpdate = confirm(`New Version (${latestVersion}) is available! Do you want to download the update?`);
            if (wantsUpdate) {
                const apkUrl = release.assets[0].browser_download_url;
                await Browser.open({ url: apkUrl });
            }
        }
    } catch (err) {
        console.log("No updates found, or offline mode.", err);
    }
}

// --- 2. SQLITE DRILL-DOWN LOGIC ---
async function getNextOptions() {
    const { CapacitorSQLite } = Capacitor.Plugins;
    const s = currentSelection;
    let query = "";
    let params = [];
    let columnToFetch = "";

    if (!s.category) {
        query = "SELECT DISTINCT category FROM products;";
        columnToFetch = "category";
    } else if (!s.material) {
        query = "SELECT DISTINCT material FROM products WHERE category = ?;";
        params = [s.category];
        columnToFetch = "material";
    } else if (!s.type) {
        query = "SELECT DISTINCT type FROM products WHERE category = ? AND material = ?;";
        params = [s.category, s.material];
        columnToFetch = "type";
    } else if (!s.size) {
        query = "SELECT DISTINCT size FROM products WHERE category = ? AND material = ? AND type = ?;";
        params = [s.category, s.material, s.type];
        columnToFetch = "size";
    }

    if (query) {
        const res = await CapacitorSQLite.query({ database: activeDB, statement: query, values: params });
        return res.values.map(row => row[columnToFetch]);
    }
    return []; 
}

function updateSearchText() {
    const s = currentSelection;
    const parts = [s.category, s.material, s.type, s.size].filter(Boolean);
    document.getElementById("search").value = parts.length > 0 ? parts.join(" > ") : "";
}

async function renderChoices() {
    updateSearchText();
    const suggestions = document.getElementById("suggestions");
    suggestions.innerHTML = ""; 

    if (currentSelection.size) {
        fetchFinalProduct();
        return;
    }

    const options = await getNextOptions();
    
    options.forEach(opt => {
        const btn = document.createElement("button");
        btn.className = "choice-btn";
        btn.textContent = opt;
        
        btn.onclick = () => {
            if (!currentSelection.category) currentSelection.category = opt;
            else if (!currentSelection.material) currentSelection.material = opt;
            else if (!currentSelection.type) currentSelection.type = opt;
            else if (!currentSelection.size) currentSelection.size = opt;
            
            renderChoices(); 
        };
        suggestions.appendChild(btn);
    });
}

async function fetchFinalProduct() {
    const { CapacitorSQLite } = Capacitor.Plugins;
    const s = currentSelection;
    
    const res = await CapacitorSQLite.query({
        database: activeDB,
        statement: "SELECT * FROM products WHERE category = ? AND material = ? AND type = ? AND size = ?;",
        values: [s.category, s.material, s.type, s.size]
    });

    if (res.values.length > 0) {
        state.items = [res.values[0]]; 
        renderSelectedProducts(); 
    }
}

// --- 3. DISCOUNT CALCULATOR & UI ---
const discountInput = document.getElementById("userDiscount");
if (discountInput) {
    discountInput.addEventListener("input", renderSelectedProducts);
}

function renderSelectedProducts() {
    const selectedProducts = document.getElementById("selectedProducts");
    selectedProducts.innerHTML = ""; 

    if (state.items.length === 0) {
        selectedProducts.innerHTML = '<div class="empty">No product selected yet.</div>';
        selectedProducts.classList.add("empty");
        return;
    }
    selectedProducts.classList.remove("empty");

    let discountVal = parseFloat(discountInput ? discountInput.value : 0) || 0;
    if (discountVal > 100) discountVal = 100;
    if (discountVal < 0) discountVal = 0;

    state.items.forEach(item => {
        const card = document.createElement("div");
        card.className = "item-card";

        const title = document.createElement("h4");
        title.textContent = `${item.category} - ${item.type}`;

        const meta = document.createElement("p");
        meta.textContent = `Size: ${item.size}`;

        const basePrice = parseFloat(item.price);
        const discountedPrice = basePrice * (1 - (discountVal / 100));

        const priceWrap = document.createElement("div");
        priceWrap.style.marginTop = "10px";
        
        const origPrice = document.createElement("span");
        origPrice.textContent = `₱${basePrice.toFixed(2)} `;
        if (discountVal > 0) {
            origPrice.style.textDecoration = "line-through";
            origPrice.style.color = "#888";
        }

        const finalPrice = document.createElement("strong");
        finalPrice.textContent = ` ₱${discountedPrice.toFixed(2)}`;
        finalPrice.style.color = "#00ff00"; 

        priceWrap.appendChild(origPrice);
        if (discountVal > 0) priceWrap.appendChild(finalPrice);

        card.appendChild(title);
        card.appendChild(meta);
        card.appendChild(priceWrap);
        selectedProducts.appendChild(card);
    });
}

// --- 4. STARTUP LOGIC ---
document.addEventListener('DOMContentLoaded', async () => {
    checkForUpdates();

    activeDB = await setupDatabase();
    if (activeDB) {
        console.log("SQLite Connection Opened!");
        await seedDatabase(activeDB);
        renderChoices(); 
    } else {
        document.getElementById("suggestions").innerHTML = "<p style='color:#ff4444'>Database only works on Android device.</p>";
    }
});

// --- 5. RESET BUTTON ---
document.getElementById("resetBtn").onclick = () => {
    currentSelection = { category: null, material: null, type: null, size: null };
    state.items = [];
    document.getElementById("search").value = "";
    document.getElementById("selectedProducts").innerHTML = '<div class="empty">No product selected yet.</div>';
    renderChoices();
};