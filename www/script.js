let activeDB = null;
let currentSelection = { category: null, material: null, type: null, size: null };
const state = { items: [] };

// --- 1. GITHUB AUTO-UPDATER (WITH RETRY LOGIC) ---
// Helper: Safely compare versions (e.g., 1.0.10 > 1.0.2)
function isNewerVersion(latest, current) {
    const v1 = latest.split('.').map(Number);
    const v2 = current.split('.').map(Number);
    for (let i = 0; i < v1.length; i++) {
        if (v1[i] > (v2[i] || 0)) return true;
        if (v1[i] < (v2[i] || 0)) return false;
    }
    return false;
}

// Helper: Try fetching API multiple times for slow Wi-Fi
async function fetchWithRetry(url, maxRetries = 3, delayMs = 3000) {
    for (let i = 0; i < maxRetries; i++) {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error('Network response failed');
            return await response.json();
        } catch (error) {
            console.log(`GitHub API attempt ${i + 1} failed. Retrying in ${delayMs / 1000}s...`);
            if (i === maxRetries - 1) throw error; // Give up after maxRetries
            await new Promise(resolve => setTimeout(resolve, delayMs)); // Wait before retrying
        }
    }
}

async function checkForUpdates() {
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) return;
    const { App, Browser } = Capacitor.Plugins;
    
    try {
        const info = await App.getInfo();
        const currentVersion = info.version; 
        
        // Use our new retry function to fetch the latest release
        const release = await fetchWithRetry('https://api.github.com/repos/LawrenceTanny/POS/releases/latest', 3, 3000);
        const latestVersion = release.tag_name.replace('v', '');
        
        if (isNewerVersion(latestVersion, currentVersion)) {
            // This confirm() creates the Yes/No notification pop-up!
            const wantsUpdate = confirm(`Update Found!\n\nVersion ${latestVersion} is available. Do you want to download and install it now?`);
            if (wantsUpdate) {
                const apkUrl = release.assets[0].browser_download_url;
                await Browser.open({ url: apkUrl });
            }
        } else {
            console.log(`App is up to date (v${currentVersion})`);
        }
    } catch (err) {
        console.log("Updater offline or failed after 3 retries.", err);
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
        params = [String(s.category)]; // Force it to be a string!
        columnToFetch = "material";
    } else if (!s.type) {
        query = "SELECT DISTINCT type FROM products WHERE category = ? AND material = ?;";
        params = [String(s.category), String(s.material)];
        columnToFetch = "type";
    } else if (!s.size) {
        query = "SELECT DISTINCT size FROM products WHERE category = ? AND material = ? AND type = ?;";
        params = [String(s.category), String(s.material), String(s.type)];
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
        values: [String(s.category), String(s.material), String(s.type), String(s.size)]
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
    // 1. Check for updates first (with slow Wi-Fi retry logic)
    checkForUpdates();

    // 2. Build the database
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

async function checkForUpdates() {
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) return;
    const { App } = Capacitor.Plugins;
    const { Filesystem, Directory } = Capacitor.Plugins;
    const { FileOpener } = Capacitor.Plugins;
    
    try {
        const info = await App.getInfo();
        const currentVersion = info.version; 
        
        // Fetch GitHub release info
        const release = await fetchWithRetry('https://api.github.com/repos/LawrenceTanny/POS/releases/latest', 3, 3000);
        const latestVersion = release.tag_name.replace('v', '');
        
        if (isNewerVersion(latestVersion, currentVersion)) {
            const wantsUpdate = confirm(`Update v${latestVersion} found! Download in background?`);
            if (!wantsUpdate) return;

            // 1. Show the Progress Bar UI
            document.getElementById('updateUI').style.display = 'block';
            const progressBar = document.getElementById('downloadProgress');
            const progressText = document.getElementById('progressText');
            
            // 2. Start the raw binary download
            const apkUrl = release.assets[0].browser_download_url;
            const response = await fetch(apkUrl);
            
            // 3. Get total file size to calculate percentage
            const totalBytes = Number(response.headers.get('content-length'));
            let receivedBytes = 0;
            const chunks = [];
            
            // 4. Read the data stream chunk by chunk
            const reader = response.body.getReader();
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                
                chunks.push(value);
                receivedBytes += value.length;
                
                // Update the Progress Bar!
                const percentage = Math.round((receivedBytes / totalBytes) * 100);
                progressBar.value = percentage;
                progressText.textContent = `${percentage}%`;
            }

            progressText.textContent = "Processing file...";

            // 5. Combine chunks and convert to Base64 (Required by Capacitor Filesystem)
            const blob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
            const readerBase64 = new FileReader();
            readerBase64.readAsDataURL(blob);
            
            readerBase64.onloadend = async () => {
                const base64Data = readerBase64.result.split(',')[1];

                // 6. Save the APK to the phone's Cache folder
                const savedFile = await Filesystem.writeFile({
                    path: 'update.apk',
                    data: base64Data,
                    directory: Directory.Cache
                });

                progressText.textContent = "Triggering Installer...";

                // 7. Force Android to open the package installer
                await FileOpener.open({
                    filePath: savedFile.uri,
                    contentType: 'application/vnd.android.package-archive'
                });
                
                // Hide UI after triggering
                setTimeout(() => { document.getElementById('updateUI').style.display = 'none'; }, 2000);
            };
        }
    } catch (err) {
        console.log("Background Updater failed: ", err);
        document.getElementById('progressText').textContent = "Download failed.";
    }
}