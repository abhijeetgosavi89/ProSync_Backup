import { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { GetCall } from "@/app/assets/apicall";
import { toast } from "sonner";

export const useCoordinators = () => {
    const [coordinators, setCoordinators] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const user = useSelector((state) => state.user.user);

    useEffect(() => {
        const fetchCoordinators = async () => {
            if (!user?.token) return;

            setIsLoading(true);
            try {
                // Fetch all active coordinators
                // The endpoint might be /coordinator/ (GET) as per routes: CoordinatorRouter.get("/coordinator/", ... fetchCoordinators);
                // fetchCoordinators in controller takes query params. If no params, it returns all sorted by createdAt desc.
                const res = await GetCall("coordinator/", {}, user.token);

                if (res.status === 200 && (res.data?.success || Array.isArray(res.data))) {
                    // Check structure: res.data.data might be the array, or res.data might be it ? 
                    // Controller returns: res.json({ success: true, total: ..., data: coordinators });
                    // So we need res.data.data
                    setCoordinators(res.data.data || []);
                } else {
                    console.error("Failed to fetch coordinators", res);
                }
            } catch (error) {
                console.error("Error fetching coordinators:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchCoordinators();
    }, [user?.token]);

    return { coordinators, isLoading };
};
