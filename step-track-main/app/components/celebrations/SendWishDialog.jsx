"use client";

import React, { useState } from "react";
import { useSelector } from "react-redux";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Textarea,
  Chip,
  Avatar,
} from "@heroui/react";
import { addToast } from "@heroui/toast";
import { PostCall } from "@/app/assets/apicall";
import { motion } from "framer-motion";

const EMOJI_OPTIONS = ["🎂", "🎉", "🌟", "🚀", "🥳", "💐", "🥂", "🎈", "❤️", "🎁"];

const QUICK_TEMPLATES = [
  "Wishing you a very Happy Birthday and a wonderful year ahead! 🎂",
  "Hope your special day is filled with joy, laughter, and celebration! 🎉",
  "May this upcoming year bring you tremendous success, good health, and happiness! ✨",
  "Cheers to celebrating another great year of working together at PROSync! 🚀",
];

export default function SendWishDialog({
  isOpen,
  onClose,
  celebration,
  onWishSent,
}) {
  const user = useSelector((state) => state.user?.user);

  const [selectedEmoji, setSelectedEmoji] = useState("🎂");
  const [message, setMessage] = useState(QUICK_TEMPLATES[0]);
  const [sending, setSending] = useState(false);

  if (!celebration) return null;

  const emp = celebration.employeeId;
  const celebrantName = emp
    ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim()
    : celebration.customLabel || "Colleague";

  const isBirthday = celebration.type === "birthday";
  const title = isBirthday
    ? `Send Birthday Wish to ${celebrantName}`
    : `Send Celebration Wish to ${celebrantName}`;

  const handleSelectTemplate = (template) => {
    setMessage(template);
  };

  const handleSend = async () => {
    if (!message.trim()) {
      addToast({
        title: "Message required",
        description: "Please write a heartfelt message to send your wish.",
        color: "warning",
      });
      return;
    }

    if (!user?.token) return;

    setSending(true);
    try {
      const payload = {
        message: message.trim(),
        emoji: selectedEmoji,
      };

      const res = await PostCall(
        `celebrations/${celebration._id}/wish`,
        payload,
        user.token,
        { suppressErrorToast: true }
      );

      if (res?.status >= 200 && res?.status < 300) {
        addToast({
          title: "Wish sent! 💌",
          description: `Your wish has been delivered to ${celebrantName}!`,
          color: "success",
        });

        if (onWishSent) {
          onWishSent(res.data?.data || res.data);
        }
        onClose();
      } else {
        addToast({
          title: "Could not send wish",
          description: res?.data?.message || "Please try again.",
          color: "danger",
        });
      }
    } catch (err) {
      console.error("Error sending wish:", err);
      addToast({
        title: "Failed to send wish",
        description: err?.message || "An unexpected error occurred.",
        color: "danger",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      backdrop="blur"
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      classNames={{
        base: "border border-white/20 dark:border-white/10 bg-background/90 backdrop-blur-xl shadow-2xl",
        header: "border-b border-border/40 pb-3",
        footer: "border-t border-border/40 pt-3",
      }}
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-base shadow-md flex-shrink-0"
                style={{
                  background: emp?.color
                    ? `linear-gradient(135deg, ${emp.color}, ${emp.color}cc)`
                    : "linear-gradient(135deg, #ec4899, #8b5cf6)",
                }}
              >
                {emp?.initials || celebrantName.charAt(0)}
              </div>
              <div className="flex flex-col">
                <span className="text-base font-semibold text-foreground">
                  {title}
                </span>
                <span className="text-xs text-muted-foreground">
                  {emp?.designation ? `${emp.designation} · ` : ""}
                  PROSync Team
                </span>
              </div>
            </ModalHeader>

            <ModalBody className="py-4 space-y-4">
              {/* Emoji Picker */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-2">
                  Pick an Emoji
                </label>
                <div className="flex flex-wrap gap-2">
                  {EMOJI_OPTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setSelectedEmoji(emoji)}
                      className={`text-2xl p-2 rounded-xl border transition-all duration-200 transform hover:scale-125 ${
                        selectedEmoji === emoji
                          ? "border-primary bg-primary/10 shadow-sm scale-110 ring-2 ring-primary/40"
                          : "border-border hover:bg-muted/50"
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Template Suggestions */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-2">
                  Quick Wishes
                </label>
                <div className="flex flex-col gap-1.5">
                  {QUICK_TEMPLATES.map((tmpl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectTemplate(tmpl)}
                      className="text-left text-xs p-2.5 rounded-lg border border-border/60 hover:border-primary/50 hover:bg-primary/5 transition-all text-muted-foreground hover:text-foreground line-clamp-1"
                    >
                      {tmpl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Message */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-2">
                  Your Message
                </label>
                <Textarea
                  value={message}
                  onValueChange={setMessage}
                  placeholder="Type a thoughtful personal wish..."
                  minRows={3}
                  maxRows={5}
                  variant="bordered"
                  className="w-full"
                />
              </div>
            </ModalBody>

            <ModalFooter>
              <Button variant="flat" color="default" onPress={onClose} disabled={sending}>
                Cancel
              </Button>
              <Button
                color="primary"
                className="bg-gradient-to-r from-pink-500 to-purple-600 font-semibold shadow-lg text-white"
                onPress={handleSend}
                isLoading={sending}
              >
                Send Wish {selectedEmoji}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
