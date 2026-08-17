import { useSelector } from "react-redux";

const useAuth = () => {
  const loggedUser = useSelector((state) => state.user.user);

  const token = loggedUser?.token;
  return token && loggedUser?._id;
};

export default useAuth;
