"use client";
import { useState, useEffect, useRef } from "react";
import {
  Button,
  Card,
  CardBody,
  Progress,
} from "@heroui/react";
import {
  Calendar,
  Users,
  BarChart3,
  CheckCircle,
  ArrowRight,
  Star,
  Shield,
  LogIn,
  Sparkles,
  Rocket,
  Trophy,
  Target,
  Scissors,
  Zap,
} from "lucide-react";
import { FireIcon } from "@heroicons/react/24/solid";

// IndexedDB setup for persistent storage
const DB_NAME = "ProSyncDB";
const STORE_NAME = "appState";
const RIBBON_KEY = "ribbonCut";

const openDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
};

const getRibbonStatus = async () => {
  try {
    const db = await openDB();
    const transaction = db.transaction([STORE_NAME], "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(RIBBON_KEY);
    
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result || false);
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.log("Error reading from IndexedDB:", error);
    return false;
  }
};

const setRibbonStatus = async (value) => {
  try {
    const db = await openDB();
    const transaction = db.transaction([STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    store.put(value, RIBBON_KEY);
    
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch (error) {
    console.log("Error writing to IndexedDB:", error);
  }
};

export default function ProSyncLaunch({ setPageState }) {
  const [showRibbon, setShowRibbon] = useState(false);
  const [ribbonCut, setRibbonCut] = useState(false);
  const [showContent, setShowContent] = useState(false);
  const [scissorPosition, setScissorPosition] = useState({ x: 50, y: 50 });
  const [glowIntensity, setGlowIntensity] = useState(0);
  const canvasRef = useRef(null);
  const fireworksCanvasRef = useRef(null);

  useEffect(() => {
    // Check IndexedDB for ribbon status
    const checkRibbonStatus = async () => {
      const hasSeenRibbon = await getRibbonStatus();
      
      if (!hasSeenRibbon) {
        setShowRibbon(true);
        // Animate glow effect
        let intensity = 0;
        const glowInterval = setInterval(() => {
          intensity = (intensity + 0.05) % 1;
          setGlowIntensity(intensity);
        }, 50);
        
        return () => clearInterval(glowInterval);
      } else {
        setShowContent(true);
      }
    };
    
    checkRibbonStatus();
  }, []);

  // Enhanced confetti with multiple colors and shapes
  const launchConfetti = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles = [];
    const particleCount = 300;
    const colors = [
      "#FF6B6B", "#4ECDC4", "#45B7D1", "#FFA07A", 
      "#98D8C8", "#F7DC6F", "#BB8FCE", "#85C1E2",
      "#FFD93D", "#6BCF7F", "#FF85A2", "#A8E6CF"
    ];

    class Particle {
      constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 12 + 4;
        this.speedY = Math.random() * -20 - 15;
        this.speedX = Math.random() * 20 - 10;
        this.color = colors[Math.floor(Math.random() * colors.length)];
        this.gravity = 0.4;
        this.friction = 0.99;
        this.rotation = Math.random() * 360;
        this.rotationSpeed = Math.random() * 20 - 10;
        this.shape = Math.random() > 0.5 ? "square" : "circle";
        this.opacity = 1;
      }

      update() {
        this.speedY += this.gravity;
        this.speedX *= this.friction;
        this.speedY *= this.friction;
        this.x += this.speedX;
        this.y += this.speedY;
        this.rotation += this.rotationSpeed;
        this.opacity -= 0.003;
      }

      draw() {
        ctx.save();
        ctx.globalAlpha = this.opacity;
        ctx.translate(this.x, this.y);
        ctx.rotate((this.rotation * Math.PI) / 180);
        ctx.fillStyle = this.color;
        
        if (this.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, this.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
        }
        
        ctx.restore();
      }
    }

    // Create particles from multiple points
    for (let i = 0; i < particleCount; i++) {
      const x = Math.random() * canvas.width;
      const y = canvas.height / 2 + Math.random() * 100 - 50;
      particles.push(new Particle(x, y));
    }

    let animationFrame;
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      particles.forEach((particle, index) => {
        particle.update();
        particle.draw();

        if (particle.y > canvas.height || particle.opacity <= 0) {
          particles.splice(index, 1);
        }
      });

      if (particles.length > 0) {
        animationFrame = requestAnimationFrame(animate);
      } else {
        cancelAnimationFrame(animationFrame);
      }
    };

    animate();
  };

  // Fireworks effect
  const launchFireworks = () => {
    const canvas = fireworksCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const fireworks = [];
    const particles = [];

    class Firework {
      constructor() {
        this.x = Math.random() * canvas.width;
        this.y = canvas.height;
        this.targetY = Math.random() * canvas.height / 2;
        this.speed = Math.random() * 3 + 5;
        this.color = `hsl(${Math.random() * 360}, 100%, 50%)`;
        this.trail = [];
      }

      update() {
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 10) this.trail.shift();
        
        this.y -= this.speed;
        
        if (this.y <= this.targetY) {
          this.explode();
          return false;
        }
        return true;
      }

      draw() {
        ctx.save();
        this.trail.forEach((pos, index) => {
          ctx.fillStyle = this.color;
          ctx.globalAlpha = index / this.trail.length;
          ctx.fillRect(pos.x - 2, pos.y - 2, 4, 4);
        });
        ctx.restore();
      }

      explode() {
        const particleCount = 100;
        for (let i = 0; i < particleCount; i++) {
          particles.push(new FireworkParticle(this.x, this.y, this.color));
        }
      }
    }

    class FireworkParticle {
      constructor(x, y, color) {
        this.x = x;
        this.y = y;
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 8 + 2;
        this.velocityX = Math.cos(angle) * speed;
        this.velocityY = Math.sin(angle) * speed;
        this.color = color;
        this.alpha = 1;
        this.decay = Math.random() * 0.02 + 0.01;
      }

      update() {
        this.velocityY += 0.1;
        this.x += this.velocityX;
        this.y += this.velocityY;
        this.alpha -= this.decay;
        return this.alpha > 0;
      }

      draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x - 2, this.y - 2, 4, 4);
        ctx.restore();
      }
    }

    let frameCount = 0;
    const animate = () => {
      ctx.fillStyle = "rgba(0, 0, 0, 0.1)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (frameCount % 15 === 0 && fireworks.length < 5) {
        fireworks.push(new Firework());
      }

      fireworks.forEach((firework, index) => {
        if (!firework.update()) {
          fireworks.splice(index, 1);
        } else {
          firework.draw();
        }
      });

      particles.forEach((particle, index) => {
        if (!particle.update()) {
          particles.splice(index, 1);
        } else {
          particle.draw();
        }
      });

      frameCount++;

      if (frameCount < 300) {
        requestAnimationFrame(animate);
      }
    };

    animate();
  };

  // Enhanced celebration sound
  const playSound = () => {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    
    const playTone = (frequency, startTime, duration, type = "sine") => {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = frequency;
      oscillator.type = type;
      
      gainNode.gain.setValueAtTime(0.2, audioContext.currentTime + startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + startTime + duration);
      
      oscillator.start(audioContext.currentTime + startTime);
      oscillator.stop(audioContext.currentTime + startTime + duration);
    };

    // Epic fanfare sequence
    playTone(523.25, 0, 0.2);
    playTone(659.25, 0.1, 0.2);
    playTone(783.99, 0.2, 0.2);
    playTone(1046.50, 0.3, 0.4);
    playTone(880.00, 0.5, 0.3);
    playTone(1046.50, 0.7, 0.5);
  };

  const handleRibbonCut = async () => {
    setRibbonCut(true);
    
    // Play enhanced sound
    playSound();
    
    // Launch confetti immediately
    setTimeout(() => {
      launchConfetti();
    }, 300);

    // Launch fireworks
    setTimeout(() => {
      launchFireworks();
    }, 800);

    // Save to IndexedDB
    await setRibbonStatus(true);

    // Show main content after animation
    setTimeout(() => {
      setShowRibbon(false);
      setShowContent(true);
    }, 4000);
  };

  const handleLogin = () => {
    setPageState("login");
  };

  const handleTryNow = () => {
    setPageState("login");
  };

  // Track mouse movement for scissor cursor
  useEffect(() => {
    if (showRibbon && !ribbonCut) {
      const handleMouseMove = (e) => {
        setScissorPosition({
          x: (e.clientX / window.innerWidth) * 100,
          y: (e.clientY / window.innerHeight) * 100,
        });
      };

      window.addEventListener("mousemove", handleMouseMove);
      return () => window.removeEventListener("mousemove", handleMouseMove);
    }
  }, [showRibbon, ribbonCut]);

  // Ribbon Cutting Screen
  if (showRibbon) {
    return (
      <div className="fixed inset-0 z-[9999] bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 overflow-hidden">
        {/* Animated custom cursor */}
        {!ribbonCut && (
          <div
            className="fixed pointer-events-none z-[10000] transition-transform duration-100"
            style={{
              left: `${scissorPosition.x}%`,
              top: `${scissorPosition.y}%`,
              transform: "translate(-50%, -50%)",
              cursor: "none",
            }}
          >
            <div className="relative animate-bounce">
              <Scissors className="w-12 h-12 text-yellow-400 filter drop-shadow-lg" />
              <div
                className="absolute inset-0 blur-xl bg-yellow-400 rounded-full"
                style={{
                  opacity: glowIntensity,
                  transform: `scale(${1 + glowIntensity * 0.5})`,
                }}
              />
            </div>
          </div>
        )}

        {/* Confetti Canvas */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 pointer-events-none z-50"
        />

        {/* Fireworks Canvas */}
        <canvas
          ref={fireworksCanvasRef}
          className="absolute inset-0 pointer-events-none z-40"
        />

        {/* Animated background stars */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {[...Array(50)].map((_, i) => (
            <div
              key={i}
              className="absolute animate-pulse"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 3}s`,
                animationDuration: `${2 + Math.random() * 3}s`,
              }}
            >
              <Star className="w-3 h-3 text-white opacity-40" />
            </div>
          ))}
        </div>

        {/* Ribbon Container */}
        <div className="relative w-full h-full flex flex-col items-center justify-center">
          {/* Top ribbon part */}
          <div
            className={`absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-br from-red-600 via-red-500 to-pink-500 transition-all duration-1000 pointer-events-none ${
              ribbonCut ? "translate-y-[-100%] rotate-[-5deg]" : ""
            }`}
            style={{
              boxShadow: "0 20px 80px rgba(0,0,0,0.5), inset 0 -20px 40px rgba(0,0,0,0.3)",
              transformStyle: "preserve-3d",
            }}
          >
            <div className="absolute inset-0 opacity-20">
              {[...Array(15)].map((_, i) => (
                <div
                  key={i}
                  className="absolute w-full h-3 bg-gradient-to-r from-transparent via-white to-transparent"
                  style={{ top: `${i * 7}%` }}
                />
              ))}
            </div>
            <div 
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white to-transparent opacity-30 animate-pulse"
              style={{
                transform: "skewX(-20deg)",
                animation: "shine 3s infinite",
              }}
            />
            <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-red-800 via-red-700 to-transparent opacity-70" />
          </div>

          {/* Bottom ribbon part */}
          <div
            className={`absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-tr from-red-600 via-red-500 to-pink-500 transition-all duration-1000 pointer-events-none ${
              ribbonCut ? "translate-y-[100%] rotate-[5deg]" : ""
            }`}
            style={{
              boxShadow: "0 -20px 80px rgba(0,0,0,0.5), inset 0 20px 40px rgba(0,0,0,0.3)",
              transformStyle: "preserve-3d",
            }}
          >
            <div className="absolute inset-0 opacity-20">
              {[...Array(15)].map((_, i) => (
                <div
                  key={i}
                  className="absolute w-full h-3 bg-gradient-to-r from-transparent via-white to-transparent"
                  style={{ top: `${i * 7}%` }}
                />
              ))}
            </div>
            <div 
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white to-transparent opacity-30"
              style={{
                transform: "skewX(-20deg)",
                animation: "shine 3s infinite",
              }}
            />
            <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-red-800 via-red-700 to-transparent opacity-70" />
          </div>

          {/* Center dashed line */}
          {!ribbonCut && (
            <div className="absolute top-1/2 left-0 right-0 transform -translate-y-1/2 z-20 pointer-events-none">
              <div className="relative w-full h-1 bg-gradient-to-r from-transparent via-white to-transparent opacity-60">
                <div 
                  className="absolute inset-0"
                  style={{
                    backgroundImage: "repeating-linear-gradient(90deg, transparent, transparent 10px, white 10px, white 20px)",
                    animation: "dash 1s linear infinite",
                  }}
                />
              </div>
            </div>
          )}

          {/* Center content */}
          <div className="relative z-30 text-center px-4">
            <div
              className={`transition-all duration-1000 ${
                ribbonCut ? "scale-150 opacity-0" : "scale-100 opacity-100"
              }`}
            >
              <div className="relative inline-block mb-8">
                <h1 className="text-7xl md:text-9xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-orange-400 to-pink-400 animate-pulse relative z-10">
                  Pro Sync
                </h1>
                <div 
                  className="absolute inset-0 blur-3xl bg-gradient-to-r from-yellow-400 to-pink-600 opacity-60 animate-pulse pointer-events-none"
                  style={{
                    animation: "glow 2s ease-in-out infinite",
                  }}
                />
              </div>
              
              <p className="text-3xl md:text-4xl text-white mb-12 font-bold flex items-center justify-center gap-4">
                <Sparkles className="w-8 h-8 animate-spin text-yellow-400" />
                Grand Opening Ceremony
                <Sparkles className="w-8 h-8 animate-spin text-yellow-400" />
              </p>

              <div className="relative inline-block">
                <Button
                  size="lg"
                  onClick={handleRibbonCut}
                  className="relative bg-gradient-to-r from-yellow-400 via-orange-500 to-red-500 text-gray-900 font-black text-2xl px-16 py-10 rounded-2xl shadow-2xl hover:scale-110 transition-all duration-300 border-4 border-white z-40 cursor-pointer"
                  startContent={<Scissors className="w-10 h-10 animate-bounce" />}
                  endContent={<Zap className="w-10 h-10 animate-pulse" />}
                >
                  <span className="relative z-10">CUT THE RIBBON!</span>
                </Button>
                
                <div 
                  className="absolute inset-0 blur-2xl bg-gradient-to-r from-yellow-400 to-orange-600 rounded-2xl opacity-75 animate-pulse pointer-events-none"
                  style={{
                    transform: `scale(${1.1 + glowIntensity * 0.2})`,
                  }}
                />
              </div>

              <p className="mt-8 text-xl text-yellow-200 font-semibold animate-bounce flex items-center justify-center gap-2">
                <Scissors className="w-6 h-6" />
                Click to cut and reveal Pro Sync!
                <Scissors className="w-6 h-6 transform scale-x-[-1]" />
              </p>

              <div className="mt-12 flex items-center justify-center gap-6">
                <div className="animate-bounce" style={{animationDelay: '0s'}}>
                  <Star className="w-10 h-10 text-yellow-400 animate-spin" />
                </div>
                <div className="animate-bounce" style={{animationDelay: '0.2s'}}>
                  <Sparkles className="w-10 h-10 text-pink-400 animate-pulse" />
                </div>
                <div className="animate-bounce" style={{animationDelay: '0.4s'}}>
                  <Trophy className="w-10 h-10 text-orange-400 animate-pulse" />
                </div>
                <div className="animate-bounce" style={{animationDelay: '0.6s'}}>
                  <Sparkles className="w-10 h-10 text-purple-400 animate-pulse" />
                </div>
                <div className="animate-bounce" style={{animationDelay: '0.8s'}}>
                  <Star className="w-10 h-10 text-blue-400 animate-spin" />
                </div>
              </div>
            </div>

            {/* Welcome message after cut */}
            <div
              className={`absolute inset-0 flex items-center justify-center transition-all duration-1000 pointer-events-none ${
                ribbonCut ? "opacity-100 scale-100" : "opacity-0 scale-50"
              }`}
            >
              <div className="text-center">
                <div className="relative inline-block mb-8">
                  <h2 className="text-6xl md:text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-green-300 via-blue-400 to-purple-400 animate-bounce">
                    🎊 Welcome! 🎊
                  </h2>
                  <div className="absolute inset-0 blur-3xl bg-gradient-to-r from-green-400 to-purple-600 opacity-70 animate-pulse" />
                </div>
                
                <p className="text-4xl md:text-5xl text-yellow-300 font-black animate-pulse mb-8">
                  to Pro Sync
                </p>
                
                <div className="flex justify-center gap-6 mb-6">
                  <Rocket className="w-16 h-16 text-white animate-bounce" />
                  <Trophy className="w-16 h-16 text-yellow-400 animate-pulse" />
                  <Star className="w-16 h-16 text-pink-400 animate-spin" />
                </div>
                
                <p className="text-2xl text-white font-bold animate-pulse">
                  🚀 Your Productivity Journey Begins Now! 🚀
                </p>
              </div>
            </div>
          </div>
        </div>

        <style jsx>{`
          @keyframes shine {
            0% { transform: translateX(-100%) skewX(-20deg); }
            100% { transform: translateX(200%) skewX(-20deg); }
          }
          
          @keyframes glow {
            0%, 100% { opacity: 0.4; transform: scale(0.9); }
            50% { opacity: 0.8; transform: scale(1.1); }
          }
          
          @keyframes dash {
            0% { background-position: 0 0; }
            100% { background-position: 20px 0; }
          }
        `}</style>
      </div>
    );
  }

  // THIS WAS MISSING - Return null was causing white screen!
  // Now we return the full landing page when showContent is true
  
  return (
    <div className="min-h-screen bg-white relative overflow-hidden">
      {/* Compact Corner Ribbon */}
      <div className="absolute top-0 right-0 z-50">
        <div className="relative">
          <div className="absolute top-4 right-[-25px] bg-gradient-to-r from-blue-500 to-purple-600 text-white px-8 py-1 text-xs font-bold transform rotate-45 shadow-lg animate-pulse">
            🚀 LIVE 🚀
          </div>
        </div>
      </div>

      {/* Minimal floating particles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="absolute animate-bounce"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 3}s`,
              animationDuration: `${3 + Math.random() * 2}s`
            }}
          >
            <Star className="w-2 h-2 text-blue-400 opacity-20" />
          </div>
        ))}
      </div>

      {/* Compact Header */}
      <header className="border-b border-gray-100 relative z-10 bg-white/90 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg flex items-center justify-center shadow-lg animate-pulse">
              <span className="text-white font-bold text-sm">P</span>
            </div>
            <span className="text-lg font-bold text-gray-900">Pro Sync</span>
            <div className="hidden sm:flex items-center bg-green-100 text-green-800 px-2 py-1 rounded-full text-xs font-medium">
              <div className="w-1.5 h-1.5 bg-green-500 rounded-full mr-1 animate-ping"></div>
              LIVE
            </div>
          </div>
          
          <Button 
            color="primary" 
            variant="light"
            size="sm"
            onPress={handleLogin}
            startContent={<LogIn className="w-4 h-4" />}
            className="hover:scale-105 transition-transform"
          >
            Login
          </Button>
        </div>
      </header>

      {/* Compact Welcome Banner */}
      <div className="bg-gradient-to-r from-blue-500 to-purple-500 text-white py-3 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-pulse"></div>
        <div className="relative z-10 flex items-center justify-center space-x-2">
          <Rocket className="w-4 h-4 animate-bounce" />
          <span className="font-bold text-sm">🎉 Welcome to Pro Sync - Your Productivity Hub!</span>
          <Sparkles className="w-4 h-4 animate-spin" />
        </div>
      </div>

      {/* Compact Hero Section */}
      <section className="py-12 text-center bg-gradient-to-br from-blue-50 to-purple-50 relative">
        <div className="max-w-3xl mx-auto px-4">
          <div className="relative inline-block mb-6">
            <div className="inline-flex items-center justify-center bg-gradient-to-r from-blue-400 to-purple-500 text-white px-4 py-2 rounded-full text-sm font-bold shadow-lg">
              <Sparkles className="w-4 h-4 mr-2 animate-spin" />
              ✨ NOW AVAILABLE! ✨
              <Rocket className="w-4 h-4 ml-2 animate-bounce" />
            </div>
          </div>
          
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-gray-900 mb-6 leading-tight">
            <span className="inline-block animate-bounce" style={{animationDelay: '0s'}}>Pro</span>
            {' '}
            <span className="inline-block animate-bounce" style={{animationDelay: '0.2s'}}>Sync</span>
            {' '}
            <span className="inline-block animate-bounce" style={{animationDelay: '0.4s'}}>is</span>
            <br />
            <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent animate-pulse">
              Live Now!
            </span>
          </h1>
          
          <p className="text-lg text-gray-700 mb-8 max-w-2xl mx-auto leading-relaxed">
            <span className="inline-flex items-center">
              <Rocket className="w-5 h-5 mr-2 animate-bounce" />
              Experience the future of team productivity!
            </span>
            <br />
            Complete task scheduling, leave management, and intelligent reporting.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
            <Button
              color="primary"
              size="lg"
              className="px-8 py-3 text-lg font-bold bg-gradient-to-r from-blue-600 to-purple-600 shadow-lg hover:scale-105 transition-all duration-200"
              onPress={handleTryNow}
              startContent={<Rocket className="w-5 h-5" />}
            >
              Launch Pro Sync
            </Button>
            <Button
              color="success"
              variant="bordered"
              size="lg"
              className="px-8 py-3 text-lg font-bold border-2 hover:scale-105 transition-all duration-200"
              onPress={handleLogin}
              startContent={<LogIn className="w-5 h-5" />}
            >
              Team Access
            </Button>
          </div>

          <div className="mb-8 max-w-md mx-auto">
            <div className="bg-white/80 backdrop-blur-sm p-4 rounded-xl shadow-lg border border-white/20">
              <div className="flex justify-between text-sm font-semibold text-gray-700 mb-2">
                <span className="flex items-center">
                  <Target className="w-4 h-4 mr-1 text-blue-600" />
                  System Status
                </span>
                <span className="text-green-600 font-bold">100% Ready</span>
              </div>
              <Progress 
                value={100} 
                color="success"
                className="h-2 mb-2"
                classNames={{
                  indicator: "bg-gradient-to-r from-green-400 to-blue-500 animate-pulse"
                }}
              />
              <div className="flex items-center justify-center space-x-3 text-xs text-gray-600">
                <div className="flex items-center">
                  <div className="w-2 h-2 bg-green-500 rounded-full mr-1 animate-pulse"></div>
                  All Systems Go
                </div>
                <div className="flex items-center">
                  <Shield className="w-3 h-3 mr-1 text-blue-500" />
                  Secure
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-sm text-gray-600">
            <div className="flex items-center animate-bounce bg-white/60 backdrop-blur-sm px-3 py-1 rounded-full shadow-md" style={{animationDelay: '0s'}}>
              <CheckCircle className="w-4 h-4 text-green-500 mr-1" />
              <span className="font-semibold">Live & Ready</span>
            </div>
            <div className="flex items-center animate-bounce bg-white/60 backdrop-blur-sm px-3 py-1 rounded-full shadow-md" style={{animationDelay: '0.5s'}}>
              <Trophy className="w-4 h-4 text-blue-500 mr-1" />
              <span className="font-semibold">Full Features</span>
            </div>
            <div className="flex items-center animate-bounce bg-white/60 backdrop-blur-sm px-3 py-1 rounded-full shadow-md" style={{animationDelay: '1s'}}>
              <Shield className="w-4 h-4 text-purple-500 mr-1" />
              <span className="font-semibold">Secure</span>
            </div>
          </div>
        </div>
      </section>

      {/* Compact Team Banner */}
      <div className="bg-gradient-to-r from-emerald-500 to-purple-500 text-white py-4 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-pulse"></div>
        <div className="relative z-10">
          <p className="font-bold text-sm flex items-center justify-center flex-wrap gap-2">
            <FireIcon className="w-5 h-5 animate-bounce" />
            <span>✨ All team features are now active and ready!</span>
            <FireIcon className="w-5 h-5 animate-bounce" />
          </p>
        </div>
      </div>

      {/* Compact Features Section */}
      <section className="py-12 bg-gradient-to-b from-white to-gray-50">
        <div className="max-w-5xl mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-black text-gray-900 mb-4">
              🚀 <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">Ready to Launch</span>
            </h2>
            <p className="text-lg text-gray-600 max-w-2xl mx-auto leading-relaxed">
              All features are live and optimized for maximum productivity!
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {/* Feature 1 */}
            <Card className="border-0 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-blue-50 to-blue-100 transform hover:scale-105 relative overflow-hidden group">
              <div className="absolute top-2 right-2 z-20">
                <div className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full animate-pulse font-bold">ACTIVE</div>
              </div>
              <CardBody className="p-6 text-center relative z-10">
                <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-blue-700 rounded-xl flex items-center justify-center mb-4 mx-auto shadow-lg group-hover:animate-bounce">
                  <Calendar className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-2">
                  Smart Scheduling
                </h3>
                <p className="text-gray-600 text-sm leading-relaxed mb-4">
                  ⚡ AI-powered task assignment with intelligent scheduling and priority management.
                </p>
                <Button 
                  color="primary" 
                  variant="flat"
                  size="sm"
                  onPress={handleTryNow}
                  endContent={<ArrowRight className="w-4 h-4" />}
                  className="group hover:scale-105 transition-transform font-bold"
                >
                  Launch Now
                </Button>
              </CardBody>
            </Card>

            {/* Feature 2 */}
            <Card className="border-0 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-green-50 to-green-100 transform hover:scale-105 relative overflow-hidden group">
              <div className="absolute top-2 right-2 z-20">
                <div className="bg-green-500 text-white text-xs px-2 py-1 rounded-full animate-pulse font-bold">READY</div>
              </div>
              <CardBody className="p-6 text-center relative z-10">
                <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-green-700 rounded-xl flex items-center justify-center mb-4 mx-auto shadow-lg group-hover:animate-bounce">
                  <Users className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-2">
                  Team Management
                </h3>
                <p className="text-gray-600 text-sm leading-relaxed mb-4">
                  🎯 Streamlined leave requests, approvals, and team coordination with real-time notifications.
                </p>
                <Button 
                  color="success" 
                  variant="flat"
                  size="sm"
                  onPress={handleTryNow}
                  endContent={<ArrowRight className="w-4 h-4" />}
                  className="group hover:scale-105 transition-transform font-bold"
                >
                  Launch Now
                </Button>
              </CardBody>
            </Card>

            {/* Feature 3 */}
            <Card className="border-0 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-purple-50 to-purple-100 transform hover:scale-105 relative overflow-hidden group">
              <div className="absolute top-2 right-2 z-20">
                <div className="bg-purple-500 text-white text-xs px-2 py-1 rounded-full animate-pulse font-bold">LIVE</div>
              </div>
              <CardBody className="p-6 text-center relative z-10">
                <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-purple-700 rounded-xl flex items-center justify-center mb-4 mx-auto shadow-lg group-hover:animate-bounce">
                  <BarChart3 className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-2">
                  Smart Analytics
                </h3>
                <p className="text-gray-600 text-sm leading-relaxed mb-4">
                  📊 Advanced analytics and insights with customizable dashboards and real-time metrics.
                </p>
                <Button 
                  color="secondary" 
                  variant="flat"
                  size="sm"
                  onPress={handleTryNow}
                  endContent={<ArrowRight className="w-4 h-4" />}
                  className="group hover:scale-105 transition-transform font-bold"
                >
                  Launch Now
                </Button>
              </CardBody>
            </Card>
          </div>
        </div>
      </section>

      {/* Compact Stats Section */}
      <section className="py-12 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-2xl md:text-3xl font-black text-gray-900 mb-10">
            🎯 <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">System Performance</span>
          </h2>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105">
              <div className="text-2xl font-black bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-2">100%</div>
              <div className="text-gray-600 font-semibold text-sm">System Uptime</div>
              <div className="w-full bg-green-200 rounded-full h-2 mt-2">
                <div className="bg-gradient-to-r from-green-400 to-blue-500 h-2 rounded-full w-full animate-pulse"></div>
              </div>
            </div>
            
            <div className="bg-white p-4 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105">
              <div className="text-2xl font-black bg-gradient-to-r from-green-600 to-blue-600 bg-clip-text text-transparent mb-2">24/7</div>
              <div className="text-gray-600 font-semibold text-sm">Available</div>
              <div className="flex justify-center mt-2">
                <div className="w-3 h-3 bg-green-500 rounded-full animate-ping"></div>
              </div>
            </div>
            
            <div className="bg-white p-4 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105">
              <div className="text-2xl font-black bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent mb-2">Active</div>
              <div className="text-gray-600 font-semibold text-sm">All Features</div>
              <div className="text-green-500 text-xl mt-2 animate-bounce">✓</div>
            </div>
            
            <div className="bg-white p-4 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105">
              <div className="text-2xl font-black bg-gradient-to-r from-indigo-600 to-blue-600 bg-clip-text text-transparent mb-2">Pro</div>
              <div className="text-gray-600 font-semibold text-sm">Team Ready</div>
              <div className="text-xl mt-2 animate-pulse">👥</div>
            </div>
          </div>
        </div>
      </section>

      {/* Compact CTA Section */}
      <section className="py-16 bg-gradient-to-br from-blue-600 via-purple-600 to-indigo-600 text-white text-center relative overflow-hidden">
        <div className="absolute inset-0">
          {[...Array(8)].map((_, i) => (
            <div
              key={i}
              className="absolute animate-pulse"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 3}s`
              }}
            >
              <Star className="w-4 h-4 text-white/20" />
            </div>
          ))}
        </div>

        <div className="max-w-3xl mx-auto px-4 relative z-10">
          <div className="relative inline-block mb-6">
            <div className="inline-flex items-center justify-center bg-gradient-to-r from-yellow-400 to-orange-500 text-gray-900 px-6 py-2 rounded-full text-sm font-black shadow-lg">
              <Sparkles className="w-4 h-4 mr-2 animate-spin" />
              ✨ READY FOR TEAM LAUNCH ✨
              <Rocket className="w-4 h-4 ml-2 animate-bounce" />
            </div>
          </div>
          
          <h2 className="text-3xl md:text-4xl font-black mb-6">
            🚀 Transform Your Team's
            <br />
            <span className="bg-gradient-to-r from-yellow-300 to-orange-300 bg-clip-text text-transparent animate-pulse">
              Productivity Today!
            </span>
          </h2>
          
          <p className="text-lg mb-8 text-blue-100 max-w-2xl mx-auto leading-relaxed">
            Pro Sync is live and optimized for maximum team efficiency. 
            <br />
            <span className="text-yellow-200 font-bold">Access all features and revolutionize your workflow!</span>
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-6">
            <Button
              color="warning"
              size="lg"
              className="px-10 py-3 text-lg font-black bg-gradient-to-r from-yellow-400 to-orange-500 text-gray-900 shadow-lg hover:scale-105 transition-all duration-300"
              onPress={handleTryNow}
              startContent={<Rocket className="w-6 h-6" />}
            >
              🎯 Launch Pro Sync
            </Button>
            <Button
              variant="bordered"
              size="lg"
              className="px-10 py-3 text-lg font-black border-2 border-white/50 text-white hover:bg-white hover:text-gray-900 hover:scale-105 transition-all duration-300"
              onPress={handleLogin}
              startContent={<LogIn className="w-6 h-6" />}
            >
              Team Access
            </Button>
          </div>
          
          <p className="text-sm text-blue-200 font-semibold">
            🎉 Join the productivity revolution - Pro Sync is live and ready!
          </p>
        </div>
      </section>

      {/* Compact Footer */}
      <footer className="py-8 bg-gray-900 text-white">
        <div className="max-w-5xl mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="flex items-center space-x-3 mb-4 md:mb-0">
              <div className="w-8 h-8 bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg flex items-center justify-center shadow-lg">
                <span className="text-white font-bold text-sm">P</span>
              </div>
              <div>
                <span className="text-lg font-black">Pro Sync</span>
                <div className="flex items-center">
                  <span className="bg-green-500 text-white px-2 py-1 rounded-full text-xs font-bold animate-pulse mr-2">
                    🚀 LIVE!
                  </span>
                </div>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              <Button 
                variant="light" 
                size="sm"
                className="text-gray-400 hover:text-white transition-colors"
                onPress={handleLogin}
              >
                Team Access
              </Button>
              <Button 
                color="primary" 
                size="sm"
                onPress={handleTryNow}
                className="bg-gradient-to-r from-blue-600 to-purple-600 shadow-lg"
                startContent={<Rocket className="w-4 h-4" />}
              >
                🎯 Launch
              </Button>
            </div>
          </div>
          
          <div className="border-t border-gray-800 mt-6 pt-6 text-center">
            <p className="text-gray-400 text-sm">
              &copy; 2025 Pro Sync. 
              <span className="text-blue-400 font-bold ml-2">
                🎉 Live Now - Transforming Team Productivity!
              </span>
            </p>
          </div>
        </div>
      </footer>

      {/* Compact Floating Action Button */}
      <div className="fixed bottom-6 right-6 z-50">
        <div className="relative group">
          <Button
            isIconOnly
            color="success"
            size="lg"
            className="w-14 h-14 shadow-xl bg-gradient-to-r from-blue-500 to-purple-500 hover:scale-110 transition-all duration-300"
            onPress={handleTryNow}
          >
            <Rocket className="w-6 h-6" />
          </Button>
          <div className="absolute -top-2 -right-2 bg-green-500 text-white text-xs px-2 py-1 rounded-full animate-pulse font-bold">
            LIVE
          </div>
        </div>
      </div>
    </div>
  );
}
