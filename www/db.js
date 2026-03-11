// www/db.js

async function setupDatabase() {
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) return null;
    const { CapacitorSQLite } = Capacitor.Plugins;

    try {
        await CapacitorSQLite.createConnection({
            database: "dlt_inventory", version: 1, encrypted: false, mode: "no-encryption"
        });
        await CapacitorSQLite.open({ database: "dlt_inventory" });

        // Notice we added a 'material' column!
        const schema = `
            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category TEXT NOT NULL,
                material TEXT NOT NULL,
                type TEXT NOT NULL,
                size TEXT NOT NULL,
                price REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_search ON products (category, material, type);
        `;
        
        await CapacitorSQLite.execute({ database: "dlt_inventory", statements: schema });
        return "dlt_inventory";
    } catch (error) {
        console.error("DB Error: ", error); return null;
    }
}

async function seedDatabase(dbName) {
    const { CapacitorSQLite } = Capacitor.Plugins;
    
    const res = await CapacitorSQLite.query({
        database: dbName, 
        statement: "SELECT COUNT(id) as count FROM products;",
        values: []
    });
    if (res.values[0].count > 0) return; // Already imported!

    // Paste your entire CSV text here
    const rawCSV = `
STAINLESS NUT NC,3/16,1.32,,,,,,
STAINLESS NUT NC,1/4,2.02,,,,,,
STAINLESS NUT NC,5/16,3.70,,,,,,
STAINLESS NUT NC,3/8,5.28,,,,,,
STAINLESS NUT NC,7/16,10.56,,,,,,
STAINLESS NUT NC,1/2,13.20,,,,,,
STAINLESS NUT NC,5/8,29.04,,,,,,
STAINLESS NUT NC,3/4,42.30,,,,,,
STAINLESS NUT NC,7/8,66.88,,,,,,
STAINLESS NUT NC,1,114.40,,,,,,
STAINLESS NUT NC,1-1/2,840.00,,,,,,
STAINLESS NUT ,3MM,1.32,,,,,,
STAINLESS NUT ,4MM,1.32,,,,,,
STAINLESS NUT ,5MM,1.32,,,,,,
STAINLESS NUT ,6MM,2.02,,,,,,
STAINLESS NUT ,8MM,3.70,,,,,,
STAINLESS NUT (1.25),10MM,10.50,,,,,,
STAINLESS NUT (1.5),10MM,9.34,,,,,,
STAINLESS NUT (1.75),12MM,13.20,,,,,,
STAINLESS NUT (2.0),14MM,39.60,,,,,,
STAINLESS NUT (2.0),16MM,49.04,,,,,,
STAINLESS NUT (2.0),18MM,79.20,,,,,,
STAINLESS NUT (2.5),20MM,53.20,,,,,,
STAINLESS NUT (2.5),22MM,184.80,,,,,,
STAINLESS NUT (3.0),24MM,105.60,,,,,,
STAINLESS NUT (3.0),27MM,680.00,,,,,,
STAINLESS NUT (2.5),30MM,468.00,,,,,,
STAINLESS NUT (2.5),36MM,936.00,,,,,,
SS LOCK NUT,3MM,2.00,,,,,,
SS LOCK NUT,4MM,2.00,,,,,,
SS LOCK NUT,5MM,2.20,,,,,,
SS LOCK NUT,6MM,2.64,,,,,,
SS LOCK NUT,8MM,5.20,,,,,,
SS LOCK NUT (1.5),10MM,11.88,,,,,,
SS LOCK NUT (1.75),12MM,19.80,,,,,,
SS LOCK NUT (1.75),16MM,79.20,,,,,,
SS LOCK NUT (1.75),20MM,165.00,,,,,,
SS LOCK NUT ,22MM,,,,,,,
SS LOCK NUT,1/4,4.14,,,,,,
SS LOCK NUT,3/8,10.00,,,,,,,,,,,,,
SS LOCK NUT,7/16,15.40,,,,,,,,,,,,,
SS LOCK NUT,1/2,23.10,,,,,,,,,,,,,
SS F/NUT ,4MM,4.00,,,,,,,,,,,,,
SS F/NUT ,5MM,4.30,,,,,,,,,,,,,
SS F/NUT ,6MM,6.30,,,,,,,,,,,,,
SS F/NUT ,8MM,10.00,,,,,,,,,,,,,
SS F/NUT ,10MM (1.5),20.00,,,,,,,,,,,,,
SS F/NUT ,12MM (1.75),34.00,,,,,,,,,,,,,
SS NUT,SIZE,SUPPLIER PRICE,,,,,,,,,,,,,
STAINLESS CAP NUT ,4MM,4.84,,,,,,,,,,,,,
STAINLESS CAP NUT ,5MM,4.84,,,,,,,,,,,,,
STAINLESS CAP NUT ,6MM,7.04,,,,,,,,,,,,,
STAINLESS CAP NUT (1.25),8MM ,10.78,,,,,,,,,,,,,
STAINLESS CAP NUT (1.25),10MM,32.00,,,,,,,,,,,,,
STAINLESS CAP NUT (1.5),10MM,22.00,,,,,,,,,,,,,
STAINLESS CAP NUT (1.25),12MM,45.00,,,,,,,,,,,,,
STAINLESS CAP NUT (1.75),12MM,35.20,,,,,,,,,,,,,
STAINLESS CAP NUT (1.5),7/16MM,20.00,,,,,,,,,,,,,
SS304 WING NUT,6MM,6.00,,,,,,,,,,,,,
SS304 WING NUT,8MM,10.00,,,,,,,,,,,,,
SS304 WING NUT,12MM,52.00,,,,,,,,,,,,,
STAINLESS NUT ,3MM,2.64,,,,,,,,,,,,,
STAINLESS NUT ,4MM,3.30,,,,,,,,,,,,,
STAINLESS NUT ,5MM,5.28,,,,,,,,,,,,,
STAINLESS NUT  ,6MM,7.92
STAINLESS NUT  ,8MM,13.20
STAINLESS NUT (1.5),10MM,22.00
STAINLESS NUT  ,10MM,22.00
STAINLESS NUT (1.75),12mm,33.44
STAINLESS NUT ,16MM,79.20
STAINLESS NUT ,20MM,132.00
STAINLESS NUT ,24MM,440.00
STAINLESS NUT ,1/4,7.92
STAINLESS NUT ,3/8,15.84
STAINLESS NUT ,1/2,33.44
STAINLESS NUT ,5/8,79.20
STAINLESS NUT ,1',572.00
`; // Add the rest of your CSV here!

    const lines = rawCSV.split('\n');
    let insertSQL = "BEGIN TRANSACTION;\n";

    for (let line of lines) {
        if (!line.trim() || line.includes("SUPPLIER PRICE")) continue; 
        
        const cols = line.split(',');
        const rawType = cols[0].toUpperCase();
        const size = cols[1].trim();
        const price = parseFloat(cols[2]);
        if (isNaN(price)) continue;

        // 1. Determine Category
        let category = "OTHER";
        if (rawType.includes("NUT") || rawType.includes("A4")) category = "NUTS";
        
        // 2. Determine Material
        let material = "SS"; // Currently your CSV is all Stainless Steel
        
        // 3. Determine Type automatically!
        let type = "Standard";
        if (rawType.includes("NC")) type = "NC (Standard)";
        if (rawType.includes("LOCK")) type = "Lock Nut";
        if (rawType.includes("CAP")) type = "Cap Nut";
        if (rawType.includes("WING")) type = "Wing Nut";
        if (rawType.includes("F/NUT")) type = "Flange Nut";
        if (rawType.includes("A4")) type = "A4-70 (Marine Grade)";
        if (rawType.includes("HELIX")) type = "Helix";
        if (rawType.includes("(")) {
            // Extracts the thread pitch like "(1.25)"
            const pitch = rawType.match(/\((.*?)\)/)[0];
            type = `MM ${pitch} Pitch`;
        } else if (size.includes("MM") && type === "Standard") {
            type = "MM (Standard)";
        }

        insertSQL += `INSERT INTO products (category, material, type, size, price) VALUES ('${category}', '${material}', '${type}', '${size}', ${price});\n`;
    }

    insertSQL += "COMMIT;";
    await CapacitorSQLite.execute({ database: dbName, statements: insertSQL });
    console.log("Database perfectly categorized and imported!");
}