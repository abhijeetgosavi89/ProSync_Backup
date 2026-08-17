import axios from 'axios';

const BASE_URL = 'http://localhost:8080/api/work-types';

// Mock user token - simply verify public access or mock headers if needed
// If your route is protected, you might need a token.
// For verification, we can try to assume we can get a token or just test if the endpoint exists (might get 401).

async function verifyWorkTypes() {
    try {
        console.log(`Testing GET ${BASE_URL}...`);
        // We expect 401 if we don't provide a token, which confirms the route IS registered.
        // If we get 404, then route is NOT working.
        try {
            await axios.get(BASE_URL);
        } catch (error) {
            if (error.response) {
                if (error.response.status === 401) {
                    console.log("✅ Success: Endpoint exists and is protected (received 401 Unauthorized).");
                    return;
                }
                if (error.response.status === 404) {
                    console.error("❌ Failure: Endpoint not found (404).");
                    return;
                }
            }
            throw error;
        }

        console.log("✅ Success: Endpoint is accessible (public?).");

    } catch (error) {
        console.error("❌ Error verifying work types:", error.message);
    }
}

verifyWorkTypes();
