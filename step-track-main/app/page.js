"use client";

import React, { useState } from "react";
import Login from "./components/Login";
// import JobVacancies from "./components/JobVacancies";
// 
export default function Page() {
  const [currentView, setCurrentView] = useState<'home' | 'login' | 'jobs'>('home');

  const renderContent = () => {
    switch (currentView) {
      case 'login':
        return <Login onBack={() => setCurrentView('home')} />;
        case 'jobs':
          // return <JobVacancies onBack={() => setCurrentView('home')} />;
          return <Login onBack={() => setCurrentView('home')} />;
      default:
        return (
          <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
            <div className="bg-white p-8 rounded-lg shadow-lg max-w-md w-full mx-4">
              <div className="text-center mb-8">
                <h1 className="text-3xl font-bold text-gray-800 mb-2">
                  Welcome to Pro Sync
                </h1>
                <p className="text-gray-600">
                  Choose an option to continue
                </p>
              </div>
              
              <div className="space-y-4">
                <button
                  onClick={() => setCurrentView('login')}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition duration-300 ease-in-out transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                >
                  🔐 Login
                </button>
                
                <button
                  onClick={() => setCurrentView('jobs')}
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-6 rounded-lg transition duration-300 ease-in-out transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
                >
                  💼 See Open Vacancies
                </button>
              </div>
              
              <div className="mt-8 text-center">
                <p className="text-sm text-gray-500">
                  Pro Sync - Streamline Your Workflow
                </p>
              </div>
            </div>
          </div>
        );
    }
  };

  return <>{renderContent()}</>;
}

