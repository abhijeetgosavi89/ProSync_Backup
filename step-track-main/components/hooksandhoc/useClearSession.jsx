import { logout } from "@/app/redux/userSlice";
import { useDispatch } from "react-redux";
import { persistor } from "@/app/redux/store";

const useClearSession = () => {
  const dispatch = useDispatch();

  return async () => {
    try {
      console.log("Starting logout process...");
      
      // 1. Clear Redux state first
      dispatch(logout());
      
      // 2. ✅ CRITICAL: Purge the persisted state
      if (persistor) {
        await persistor.purge();
        await persistor.flush(); // Ensure all pending writes are completed
        console.log("Persistor purged and flushed successfully");
      }
      
      // 3. Clear localStorage items (including persist:root which is your key)
      const keysToRemove = [
        "token",
        "user", 
        "authToken",
        "refreshToken",
        "persist:root", // ✅ This matches your persistConfig key
      ];
      
      keysToRemove.forEach(key => {
        localStorage.removeItem(key);
        console.log(`Removed ${key} from localStorage`);
      });
      
      // 4. Clear sessionStorage
      sessionStorage.clear();
      
      // 5. Clear cookies if any
      document.cookie.split(";").forEach((c) => {
        document.cookie = c
          .replace(/^ +/, "")
          .replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/");
      });
      
      console.log("Session cleared successfully");
      return true;
      
    } catch (error) {
      console.log("Error clearing session:", error);
      // Still dispatch logout even if clearing fails
      dispatch(logout());
      return false;
    }
  };
};

export default useClearSession;
