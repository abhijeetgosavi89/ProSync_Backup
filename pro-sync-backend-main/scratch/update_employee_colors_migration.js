require('dotenv').config();
const mongoose = require('mongoose');

async function migrate() {
    const dbUri = process.env.DB_URI_PROD || process.env.DB_URI_DEV;
    console.log('Connecting to:', dbUri ? dbUri.replace(/:[^:@]+@/, ':****@') : 'undefined');

    try {
        await mongoose.connect(dbUri);
        console.log('✅ Connected to database');

        const employeesCollection = mongoose.connection.collection('employees');
        const tasksCollection = mongoose.connection.collection('tasks');
        const devTasksCollection = mongoose.connection.collection('developmenttasks');
        const itTasksCollection = mongoose.connection.collection('ittasks');
        const trainingTasksCollection = mongoose.connection.collection('trainingtasks');

        // Target 1: Swapnil Jadhav
        // Current color: #2BEA42 -> New color: #0047AB (Bright Royal Blue)
        const swapnil = await employeesCollection.findOne({ 
            firstName: 'Swapnil', 
            lastName: 'Jadhav',
            isDeleted: false 
        });

        if (swapnil) {
            const oldColor = swapnil.color;
            const newColor = '#0047AB';
            console.log(`Updating Swapnil Jadhav: ${oldColor} -> ${newColor}`);
            
            await employeesCollection.updateOne({ _id: swapnil._id }, { $set: { color: newColor } });
            
            // Sync tasks
            const tRes = await tasksCollection.updateMany(
                { "employee._id": swapnil._id },
                { $set: { "employee.$[elem].color": newColor } },
                { arrayFilters: [ { "elem._id": swapnil._id } ] }
            );
            const dRes = await devTasksCollection.updateMany(
                { "employee._id": swapnil._id },
                { $set: { "employee.$[elem].color": newColor } },
                { arrayFilters: [ { "elem._id": swapnil._id } ] }
            );
            const iRes = await itTasksCollection.updateMany(
                { "employee._id": swapnil._id },
                { $set: { "employee.$[elem].color": newColor } },
                { arrayFilters: [ { "elem._id": swapnil._id } ] }
            );
            const trRes = await trainingTasksCollection.updateMany(
                { "employee._id": swapnil._id },
                { $set: { "employee.$[elem].color": newColor } },
                { arrayFilters: [ { "elem._id": swapnil._id } ] }
            );

            console.log(`Synced Swapnil's color to tasks: Tasks=${tRes.modifiedCount}, DevTasks=${dRes.modifiedCount}, ITTasks=${iRes.modifiedCount}, TrainingTasks=${trRes.modifiedCount}`);
        } else {
            console.log('Swapnil Jadhav not found');
        }

        // Target 2: Pooja Kondhalkar
        // Current color: #4EF01D -> New color: #FF4500 (Vibrant Orange-Red)
        const pooja = await employeesCollection.findOne({ 
            firstName: 'Pooja', 
            lastName: 'Kondhalkar',
            isDeleted: false 
        });

        if (pooja) {
            const oldColor = pooja.color;
            const newColor = '#FF4500';
            console.log(`Updating Pooja Kondhalkar: ${oldColor} -> ${newColor}`);
            
            await employeesCollection.updateOne({ _id: pooja._id }, { $set: { color: newColor } });
            
            // Sync tasks
            const tRes = await tasksCollection.updateMany(
                { "employee._id": pooja._id },
                { $set: { "employee.$[elem].color": newColor } },
                { arrayFilters: [ { "elem._id": pooja._id } ] }
            );
            const dRes = await devTasksCollection.updateMany(
                { "employee._id": pooja._id },
                { $set: { "employee.$[elem].color": newColor } },
                { arrayFilters: [ { "elem._id": pooja._id } ] }
            );
            const iRes = await itTasksCollection.updateMany(
                { "employee._id": pooja._id },
                { $set: { "employee.$[elem].color": newColor } },
                { arrayFilters: [ { "elem._id": pooja._id } ] }
            );
            const trRes = await trainingTasksCollection.updateMany(
                { "employee._id": pooja._id },
                { $set: { "employee.$[elem].color": newColor } },
                { arrayFilters: [ { "elem._id": pooja._id } ] }
            );

            console.log(`Synced Pooja's color to tasks: Tasks=${tRes.modifiedCount}, DevTasks=${dRes.modifiedCount}, ITTasks=${iRes.modifiedCount}, TrainingTasks=${trRes.modifiedCount}`);
        } else {
            console.log('Pooja Kondhalkar not found');
        }

        // Sync Arati Hadawale color just in case it's mismatched in tasks
        const arati = await employeesCollection.findOne({ 
            firstName: 'Arati', 
            lastName: 'Hadawale',
            isDeleted: false 
        });

        if (arati) {
            const color = arati.color || '#13FA3F';
            console.log(`Ensuring Arati Hadawale color is synced: ${color}`);
            
            const tRes = await tasksCollection.updateMany(
                { "employee._id": arati._id },
                { $set: { "employee.$[elem].color": color } },
                { arrayFilters: [ { "elem._id": arati._id } ] }
            );
            const dRes = await devTasksCollection.updateMany(
                { "employee._id": arati._id },
                { $set: { "employee.$[elem].color": color } },
                { arrayFilters: [ { "elem._id": arati._id } ] }
            );
            const iRes = await itTasksCollection.updateMany(
                { "employee._id": arati._id },
                { $set: { "employee.$[elem].color": color } },
                { arrayFilters: [ { "elem._id": arati._id } ] }
            );
            const trRes = await trainingTasksCollection.updateMany(
                { "employee._id": arati._id },
                { $set: { "employee.$[elem].color": color } },
                { arrayFilters: [ { "elem._id": arati._id } ] }
            );

            console.log(`Synced Arati's color to tasks: Tasks=${tRes.modifiedCount}, DevTasks=${dRes.modifiedCount}, ITTasks=${iRes.modifiedCount}, TrainingTasks=${trRes.modifiedCount}`);
        }

        console.log('Migration finished successfully!');

    } catch (error) {
        console.error('❌ Migration Error:', error.message);
    } finally {
        await mongoose.disconnect();
        console.log('🔌 Disconnected from database');
    }
}

migrate();
