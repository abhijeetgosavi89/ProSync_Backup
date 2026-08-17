/**
 * Custom console.log function with styling options
 * @param {any} message - The message to log
 * @param {Object} options - Styling options
 * @param {string} options.type - Log type (info, success, warning, error, debug)
 * @param {string} options.background - Custom background color (CSS color)
 * @param {string} options.color - Custom text color (CSS color)
 * @param {string} options.label - Custom label for the log
 * @param {boolean} options.bold - Whether to make the text bold
 * @param {boolean} options.italic - Whether to make the text italic
 * @param {boolean} options.timestamp - Whether to include a timestamp
 */
export const print = (message, options = {}) => {
  // Default options
  const defaults = {
    type: "info",
    background: null,
    color: null,
    label: null,
    bold: false,
    italic: false,
    timestamp: false,
  };

  // Merge options with defaults
  const settings = { ...defaults, ...options };

  // Predefined styles for different log types
  const styles = {
    info: { background: "#007bff", color: "white", label: "INFO" },
    success: { background: "#28a745", color: "white", label: "SUCCESS" },
    warning: { background: "#ffc107", color: "black", label: "WARNING" },
    error: { background: "#dc3545", color: "white", label: "ERROR" },
    debug: { background: "#6c757d", color: "white", label: "DEBUG" },
  };

  // Get style based on type or use custom styles
  const style = styles[settings.type] || styles.info;

  // Apply custom overrides
  const bg = settings.background || style.background;
  const color = settings.color || style.color;
  const label = settings.label || style.label;

  // Build style string
  let styleString = `background: ${bg}; color: ${color}; padding: 2px 5px; border-radius: 3px;`;

  if (settings.bold) styleString += "font-weight: bold;";
  if (settings.italic) styleString += "font-style: italic;";

  // Add timestamp if requested
  let timeString = "";
  if (settings.timestamp) {
    const now = new Date();
    timeString = `[${now.toLocaleTimeString()}] `;
  }

  // Log with style
  console.log(`%c${timeString}${label}`, styleString, message);
};

// Examples of usage
// Basic usage
// print("This is a standard info message");

// // Different message types
// print("Operation completed successfully", { type: "success" });
// print("Something might be wrong", { type: "warning" });
// print("Something went wrong!", { type: "error" });
// print("Debugging information", { type: "debug" });

// // With custom options
// print("Custom styled message", {
//   background: "purple",
//   color: "yellow",
//   label: "CUSTOM",
//   bold: true,
//   timestamp: true,
// });

// // Objects work too
// print({ user: "John", id: 123 }, { type: "info", timestamp: true });
