import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  user: null, // Stores user data
  isAuthenticated: false, // Check if the user is logged in
  darkMode: false, // Dark mode state
  employeHours: [],
  underEditTask: [],
};

const userSlice = createSlice({
  name: "user",
  initialState,
  reducers: {
    login: (state, action) => {
      state.user = action.payload;
      state.isAuthenticated = true; // Ensure authentication state is updated
      state.employeHours = []
      state.underEditTask = []
    },
    logout: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.employeHours = []
      state.underEditTask = []
    },
    // Merge fresh fields (HR flags, edited profile values) into the persisted user.
    updateUser: (state, action) => {
      if (state.user) state.user = { ...state.user, ...action.payload };
    },
    setDarkMode: (state, action) => {
      state.darkMode = action.payload;
    },
    setEmployeHours: (state, action) => {
      state.employeHours = action.payload
    },
    setUnderEditTask: (state, action) => {
      state.underEditTask = action.payload
    },
    setScheduleRefreshTrigger: (state, action) => {
      state.scheduleRefreshTrigger = action.payload;
    },
  },
});

export const { login, logout, updateUser, setDarkMode, setEmployeHours, setUnderEditTask, setScheduleRefreshTrigger } = userSlice.actions;
export const userReducer = userSlice.reducer;
