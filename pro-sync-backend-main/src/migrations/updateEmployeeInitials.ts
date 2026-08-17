/**
 * Migration Script: Update Employee Initials to 3-Letter Format
 * 
 * This script updates all existing employees to have 3-letter initials
 * using First + Middle + Last name initials.
 * 
 * Run with: npx ts-node src/migrations/updateEmployeeInitials.ts
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Employee from '../models/employeeModel/employee.model';

dotenv.config();

const COLORS_PALETTE = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
    '#F8B500', '#00CED1', '#FF69B4', '#32CD32', '#FF8C00',
    '#BA55D3', '#20B2AA', '#FF6347', '#4682B4', '#9ACD32',
    '#E74C3C', '#3498DB', '#2ECC71', '#9B59B6', '#F39C12',
    '#1ABC9C', '#E91E63', '#00BCD4', '#8BC34A', '#FF5722',
    '#673AB7', '#009688', '#CDDC39', '#795548', '#607D8B'
];

async function updateEmployeeInitials() {
    try {
        // Connect to MongoDB
        const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
        if (!dbUri) {
            throw new Error('Database URI not found in environment variables');
        }

        await mongoose.connect(dbUri);
        console.log('✅ Connected to database');

        // Find all employees
        const employees = await Employee.find({ isDeleted: { $ne: true } });
        console.log(`📊 Found ${employees.length} employees to update`);

        let updated = 0;
        let skipped = 0;
        const usedColors = new Set<string>();

        // First pass: collect all current colors
        employees.forEach(emp => {
            if (emp.color) usedColors.add(emp.color.toUpperCase());
        });

        for (const employee of employees) {
            const firstName = employee.firstName || '';
            const middleName = employee.middleName || '';
            const lastName = employee.lastName || '';

            // Generate 3-letter initials
            const newInitials = (
                (firstName.charAt(0) || '') +
                (middleName.charAt(0) || '') +
                (lastName.charAt(0) || '')
            ).toUpperCase();

            // Check if update needed
            const needsInitialUpdate = employee.initials !== newInitials && newInitials.length >= 2;

            // Check if color exists and is valid
            let needsColorUpdate = !employee.color || !/^#[0-9A-Fa-f]{6}$/.test(employee.color);

            if (needsInitialUpdate || needsColorUpdate) {
                const updateData: any = {};

                if (needsInitialUpdate) {
                    updateData.initials = newInitials;
                }

                if (needsColorUpdate) {
                    // Assign a unique color from palette
                    let newColor = COLORS_PALETTE.find(c => !usedColors.has(c.toUpperCase()));

                    // If palette exhausted, generate random
                    if (!newColor) {
                        do {
                            const letters = '0123456789ABCDEF';
                            newColor = '#';
                            for (let i = 0; i < 6; i++) {
                                newColor += letters[Math.floor(Math.random() * 16)];
                            }
                        } while (usedColors.has(newColor.toUpperCase()));
                    }

                    usedColors.add(newColor.toUpperCase());
                    updateData.color = newColor;
                }

                await Employee.findByIdAndUpdate(employee._id, updateData);
                console.log(`✅ Updated ${employee.firstName} ${employee.lastName}: ${employee.initials || 'N/A'} → ${updateData.initials || employee.initials}${updateData.color ? `, color: ${updateData.color}` : ''}`);
                updated++;
            } else {
                skipped++;
            }
        }

        console.log(`\n📊 Summary:`);
        console.log(`   ✅ Updated: ${updated} employees`);
        console.log(`   ⏭️  Skipped: ${skipped} employees (already correct)`);
        console.log(`   📋 Total: ${employees.length} employees`);

    } catch (error) {
        console.error('❌ Migration failed:', error);
    } finally {
        await mongoose.disconnect();
        console.log('\n🔌 Disconnected from database');
    }
}

// Run the migration
updateEmployeeInitials();
