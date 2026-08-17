"use client";
import React, { useState, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle2 } from "lucide-react";

/**
 * FormField - Reusable form field with real-time validation
 * Supports: input, select, checkbox, textarea
 */
export function FormField({
    type = "text",
    name,
    label,
    value,
    onChange,
    onBlur,
    error,
    touched,
    required,
    placeholder,
    options = [],
    disabled,
    className,
    helperText,
    showValidState = true,
    ...props
}) {
    const hasError = touched && error;
    const isValid = touched && !error && value && showValidState;

    const baseInputClasses = cn(
        "transition-all duration-200",
        hasError && "border-red-500 focus:border-red-500 focus:ring-red-500/20",
        isValid && "border-green-500 focus:border-green-500 focus:ring-green-500/20",
        className
    );

    const renderInput = () => {
        switch (type) {
            case "select":
                return (
                    <Select
                        value={value}
                        onValueChange={(val) => onChange({ target: { name, value: val } })}
                        disabled={disabled}
                    >
                        <SelectTrigger className={baseInputClasses}>
                            <SelectValue placeholder={placeholder || `Select ${label}`} />
                        </SelectTrigger>
                        <SelectContent>
                            {options.map((opt) => (
                                <SelectItem
                                    key={typeof opt === "object" ? opt.value : opt}
                                    value={typeof opt === "object" ? opt.value : opt}
                                >
                                    {typeof opt === "object" ? opt.label : opt}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                );

            case "checkbox":
                return (
                    <div className="flex items-center space-x-2">
                        <Checkbox
                            id={name}
                            checked={value}
                            onCheckedChange={(checked) =>
                                onChange({ target: { name, value: checked } })
                            }
                            disabled={disabled}
                        />
                        <Label htmlFor={name} className="text-sm font-normal cursor-pointer">
                            {label}
                        </Label>
                    </div>
                );

            case "textarea":
                return (
                    <textarea
                        id={name}
                        name={name}
                        value={value || ""}
                        onChange={onChange}
                        onBlur={onBlur}
                        placeholder={placeholder}
                        disabled={disabled}
                        className={cn(
                            "flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
                            baseInputClasses
                        )}
                        {...props}
                    />
                );

            default:
                return (
                    <div className="relative">
                        <Input
                            id={name}
                            name={name}
                            type={type}
                            value={value || ""}
                            onChange={onChange}
                            onBlur={onBlur}
                            placeholder={placeholder}
                            disabled={disabled}
                            className={cn(baseInputClasses, "pr-10")}
                            {...props}
                        />
                        {/* Validation icon */}
                        {(hasError || isValid) && (
                            <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                {hasError ? (
                                    <AlertCircle className="w-4 h-4 text-red-500" />
                                ) : (
                                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                                )}
                            </div>
                        )}
                    </div>
                );
        }
    };

    // Don't render label for checkbox (it's inline)
    if (type === "checkbox") {
        return (
            <div className="space-y-1">
                {renderInput()}
                {hasError && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {error}
                    </p>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-2">
            {label && (
                <Label htmlFor={name} className={cn(hasError && "text-red-500")}>
                    {label}
                    {required && <span className="text-red-500 ml-0.5">*</span>}
                </Label>
            )}
            {renderInput()}
            {hasError && (
                <p className="text-xs text-red-500 flex items-center gap-1 animate-slide-in-up">
                    <AlertCircle className="w-3 h-3" />
                    {error}
                </p>
            )}
            {helperText && !hasError && (
                <p className="text-xs text-gray-500">{helperText}</p>
            )}
        </div>
    );
}

/**
 * useFormValidation - Hook for form validation with Zod
 */
export function useFormValidation(schema, initialValues = {}) {
    const [values, setValues] = useState(initialValues);
    const [errors, setErrors] = useState({});
    const [touched, setTouched] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    const validateField = useCallback(
        (name, value) => {
            try {
                const fieldSchema = schema.shape[name];
                if (fieldSchema) {
                    fieldSchema.parse(value);
                    setErrors((prev) => {
                        const next = { ...prev };
                        delete next[name];
                        return next;
                    });
                }
            } catch (error) {
                if (error.issues?.[0]) {
                    setErrors((prev) => ({
                        ...prev,
                        [name]: error.issues[0].message,
                    }));
                }
            }
        },
        [schema]
    );

    const handleChange = useCallback(
        (e) => {
            const { name, value, type, checked } = e.target;
            const newValue = type === "checkbox" ? checked : value;

            setValues((prev) => ({ ...prev, [name]: newValue }));

            // Real-time validation on change (after first touch)
            if (touched[name]) {
                validateField(name, newValue);
            }
        },
        [touched, validateField]
    );

    const handleBlur = useCallback(
        (e) => {
            const { name, value } = e.target;
            setTouched((prev) => ({ ...prev, [name]: true }));
            validateField(name, value);
        },
        [validateField]
    );

    const validate = useCallback(() => {
        const result = schema.safeParse(values);

        if (result.success) {
            setErrors({});
            return true;
        }

        const newErrors = {};
        result.error.issues.forEach((issue) => {
            const path = issue.path.join(".");
            if (!newErrors[path]) {
                newErrors[path] = issue.message;
            }
        });

        setErrors(newErrors);
        setTouched(
            Object.keys(values).reduce((acc, key) => ({ ...acc, [key]: true }), {})
        );

        return false;
    }, [schema, values]);

    const handleSubmit = useCallback(
        async (onSubmit) => {
            setIsSubmitting(true);

            if (validate()) {
                try {
                    await onSubmit(values);
                } catch (error) {
                    console.error("Form submission error:", error);
                }
            }

            setIsSubmitting(false);
        },
        [validate, values]
    );

    const reset = useCallback(() => {
        setValues(initialValues);
        setErrors({});
        setTouched({});
        setIsSubmitting(false);
    }, [initialValues]);

    const setFieldValue = useCallback((name, value) => {
        setValues((prev) => ({ ...prev, [name]: value }));
    }, []);

    return {
        values,
        errors,
        touched,
        isSubmitting,
        handleChange,
        handleBlur,
        handleSubmit,
        validate,
        reset,
        setFieldValue,
        setValues,
    };
}

export default FormField;
