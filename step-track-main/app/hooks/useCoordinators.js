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
                // Fetch all coordinators (assuming /coordinator/ returns all list)
                const res = await GetCall("coordinator/", user.token);
                if (res.status === 200 && res.data?.success) {
                    setCoordinators(res.data.data || []);
                } else {
                    console.error("Failed to fetch coordinators", res);
                    // toast.error("Failed to load coordinators");
                }
            } catch (error) {
                console.error("Error fetching coordinators:", error);
                // toast.error("Error loading coordinators");
            } finally {
                setIsLoading(false);
            }
        };

        fetchCoordinators();
    }, [user?.token]);

    return { coordinators, isLoading };
};
