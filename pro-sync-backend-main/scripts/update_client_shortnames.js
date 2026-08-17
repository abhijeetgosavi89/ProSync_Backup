const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

// Define the schema here to ensure we have access to it without loading the full app
const clientSchema = new mongoose.Schema({
    name: String,
    shortName: String
}, { strict: false });

const Client = mongoose.model("Client", clientSchema);

const URI = process.env.DB_URI_PROD || process.env.MONGODB_URI;

if (!URI) {
    console.error("DB_URI_PROD is not defined in the environment.");
    process.exit(1);
}

const getFallbackShortName = (fullName) => {
    if (!fullName || fullName === "Unknown") return "N/A";
    if (fullName.length <= 6) return fullName.toUpperCase();
    const hyphenMatch = fullName.match(/^([A-Za-z]+-[A-Za-z&]+)/)
    if (hyphenMatch) return hyphenMatch[1].toUpperCase().substring(0, 6);
    const words = fullName.split(/\s+/).filter(Boolean);
    if (words.length === 1) return fullName.substring(0, 4).toUpperCase();
    return words.map(w => w[0]?.toUpperCase() || "").join("").substring(0, 4);
};

const runMigration = async () => {
    try {
        console.log("Connecting to MongoDB...");
        await mongoose.connect(URI);
        console.log("Connected to MongoDB successfully.");

        const clients = await Client.find({});
        console.log(`Found ${clients.length} clients to process.`);

        let updatedCount = 0;

        for (const client of clients) {
            let isUpdated = false;

            // 1. If it's CQ Structural, specifically set to CQ
            if (client.name === "CQ Structural" && client.shortName !== "CQ") {
                client.shortName = "CQ";
                isUpdated = true;
            }

            // 2. If shortName is still missing, set it to the fallback value
            if (!client.shortName) {
                client.shortName = getFallbackShortName(client.name);
                isUpdated = true;
            }

            if (isUpdated) {
                await client.save();
                console.log(`Updated client: ${client.name} -> ${client.shortName}`);
                updatedCount++;
            }
        }

        console.log(`Migration complete. Updated ${updatedCount} clients.`);

    } catch (error) {
        console.error("Error running migration:", error);
    } finally {
        await mongoose.disconnect();
        console.log("Disconnected from MongoDB.");
        process.exit(0);
    }
};

runMigration();
