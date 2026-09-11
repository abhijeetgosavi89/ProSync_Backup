"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Chip,
  Avatar,
  Card,
  CardBody,
} from "@heroui/react";
import { motion, AnimatePresence } from "framer-motion";
import moment from "moment";
import { GetCall } from "@/app/assets/apicall";

// Particle generator for full-screen celebration confetti
function CelebratoryConfetti() {
  const pieces = useMemo(() => {
    return Array.from({ length: 45 }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      size: Math.random() * 8 + 6,
      delay: Math.random() * 2,
      duration: Math.random() * 3 + 2.5,
      color: [
        "#f43f5e",
        "#ec4899",
        "#a855f7",
        "#6366f1",
        "#3b82f6",
        "#10b981",
        "#f59e0b",
        "#e11d48",
      ][Math.floor(Math.random() * 8)],
      rotation: Math.random() * 360,
    }));
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
      {pieces.map((p) => (
        <motion.div
          key={p.id}
          className="absolute rounded-sm shadow-sm"
          style={{
            left: `${p.x}vw`,
            top: "-20px",
            width: `${p.size}px`,
            height: `${p.size * 1.4}px`,
            backgroundColor: p.color,
          }}
          initial={{ y: -20, rotate: 0, opacity: 1 }}
          animate={{
            y: ["0vh", "110vh"],
            x: [`0px`, `${(p.id % 2 === 0 ? 1 : -1) * (Math.random() * 120 + 30)}px`],
            rotate: p.rotation + 720,
            opacity: [1, 1, 0.8, 0],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            repeatDelay: Math.random() * 2,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

export default function BirthdayGreetingModal({
  isOpen,
  onClose,
  celebration,
}) {
  const user = useSelector((state) => state.user?.user);

  const [activeTab, setActiveTab] = useState("greeting"); // "greeting" | "wishes"
  const [likes, setLikes] = useState({});

  if (!celebration) return null;

  const emp = celebration.employeeId;
  const celebrantName = emp
    ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim()
    : "Celebrant";
  const firstName = emp?.firstName || celebrantName.split(" ")[0] || "Friend";

  const isBirthday = celebration.type === "birthday";
  const wishes = celebration.wishes || [];

  const handleLike = (wishId) => {
    setLikes((prev) => ({
      ...prev,
      [wishId]: !prev[wishId],
    }));
  };

  return (
    <>
      <AnimatePresence>{isOpen && <CelebratoryConfetti />}</AnimatePresence>

      <Modal
        backdrop="blur"
        isOpen={isOpen}
        onClose={onClose}
        size="2xl"
        classNames={{
          base: "border border-white/20 dark:border-white/10 bg-background/95 backdrop-blur-2xl shadow-2xl overflow-hidden rounded-3xl",
          header: "p-0",
          body: "p-6",
          footer: "border-t border-border/40 py-3 px-6",
        }}
      >
        <ModalContent>
          {() => (
            <>
              {/* Festive Top Banner */}
              <div className="relative w-full h-44 bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 flex flex-col items-center justify-center text-white text-center p-6 overflow-hidden">
                {/* Background decorative circles */}
                <div className="absolute -top-10 -left-10 w-40 h-40 bg-white/10 rounded-full blur-xl" />
                <div className="absolute -bottom-10 -right-10 w-48 h-48 bg-amber-400/20 rounded-full blur-2xl" />

                {/* Animated Cake / Sparkle Icon */}
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                  className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-4xl shadow-inner border border-white/30 mb-2"
                >
                  {isBirthday ? "🎂" : "🎉"}
                </motion.div>

                <motion.span
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-xs uppercase tracking-widest font-extrabold px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm border border-white/30 shadow-sm"
                >
                  {isBirthday ? "✨ It's Your Birthday! ✨" : "✨ Happy Work Anniversary! ✨"}
                </motion.span>

                <motion.h2
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="text-2xl sm:text-3xl font-black mt-1 tracking-tight text-white drop-shadow-md"
                >
                  Happy {isBirthday ? "Birthday" : "Anniversary"}, {firstName}! 🎈
                </motion.h2>
              </div>

              <ModalBody className="space-y-5">
                {/* Navigation Pills */}
                <div className="flex justify-center gap-2 border-b border-border/50 pb-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab("greeting")}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                      activeTab === "greeting"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  >
                    🎉 Birthday Message
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("wishes")}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      activeTab === "wishes"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  >
                    💌 Wishes Wall
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20 font-bold">
                      {wishes.length}
                    </span>
                  </button>
                </div>

                {activeTab === "greeting" ? (
                  <div className="flex flex-col items-center text-center space-y-4 py-2">
                    <div className="p-6 rounded-2xl bg-gradient-to-br from-pink-500/10 via-purple-500/5 to-indigo-500/10 border border-primary/20 max-w-lg">
                      <p className="text-sm sm:text-base text-foreground/90 leading-relaxed italic">
                        "{isBirthday
                          ? "Wishing you an extraordinary day full of cheer, great moments, and joy! Thank you for being such an impactful part of the PROSync team. May this year ahead bring you tremendous happiness, good health, and stellar achievements!"
                          : "Congratulations on celebrating another milestone year with PROSync! Your commitment, dedication, and camaraderie make our team truly thrive. Here's to achieving even greater heights together!"}"
                      </p>
                      <div className="mt-4 pt-4 border-t border-border/40 flex items-center justify-center gap-2 text-xs font-semibold text-primary">
                        <span>🌟 With warm regards, Management & PROSync Team</span>
                      </div>
                    </div>

                    {wishes.length > 0 && (
                      <div
                        onClick={() => setActiveTab("wishes")}
                        className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-primary transition-colors flex items-center gap-1.5"
                      >
                        <span>You have received {wishes.length} wish{wishes.length > 1 ? "es" : ""} from your teammates!</span>
                        <span className="underline">View Wishes Wall →</span>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Wishes Wall */
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {wishes.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground space-y-2">
                        <span className="text-3xl block">💌</span>
                        <p className="text-sm font-medium">No wishes posted yet today.</p>
                        <p className="text-xs text-muted-foreground/80">
                          Your teammates can see your celebration on their dashboard and send greetings throughout the day!
                        </p>
                      </div>
                    ) : (
                      wishes.map((w, idx) => {
                        const sender = w.senderId;
                        const senderName = sender
                          ? `${sender.firstName || ""} ${sender.lastName || ""}`.trim()
                          : "Teammate";
                        const isLiked = likes[w._id || idx];

                        return (
                          <div
                            key={w._id || idx}
                            className="p-3.5 rounded-2xl bg-card border border-border/70 hover:border-primary/40 transition-all flex items-start gap-3 shadow-sm"
                          >
                            <div
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shadow-sm flex-shrink-0"
                              style={{
                                background: sender?.color
                                  ? `linear-gradient(135deg, ${sender.color}, ${sender.color}cc)`
                                  : "linear-gradient(135deg, #3b82f6, #06b6d4)",
                              }}
                            >
                              {sender?.initials || senderName.charAt(0)}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold text-foreground">
                                    {senderName}
                                  </span>
                                  {sender?.designation && (
                                    <span className="text-[10px] text-muted-foreground hidden sm:inline">
                                      · {sender.designation}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-muted-foreground">
                                  {moment(w.createdAt).fromNow()}
                                </span>
                              </div>

                              <p className="text-xs text-foreground/90 mt-1 bg-muted/40 p-2.5 rounded-xl border border-border/30 relative">
                                <span className="mr-1 text-sm">{w.emoji || "🎂"}</span>
                                {w.message}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleLike(w._id || idx)}
                              className={`p-1.5 rounded-lg text-sm transition-transform hover:scale-125 ${
                                isLiked ? "text-rose-500 scale-110" : "text-muted-foreground hover:text-rose-400"
                              }`}
                              title="Like wish"
                            >
                              {isLiked ? "❤️" : "🤍"}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </ModalBody>

              <ModalFooter className="flex items-center justify-between">
                <div className="text-xs text-muted-foreground">
                  Enjoy your special day! 🌟
                </div>
                <Button
                  color="primary"
                  className="bg-gradient-to-r from-pink-500 to-purple-600 font-semibold shadow-md text-white"
                  onPress={onClose}
                >
                  Thank You Everyone! ❤️
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}
