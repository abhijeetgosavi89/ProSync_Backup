import Client from "../models/clientModel/client.model";
import { logClientCreation, logClientUpdate, logClientDeletion } from "./auditLogService";
import mongoose from "mongoose";

export const addClient = async (name: string, shortName: string, email: string, phone: string, address: string, createdBy: any) => {
  try {
    if (!name) throw new Error('Client name is missing');
    if (!email) throw new Error('Client email is missing');
    if (!phone) throw new Error('Client phone is missing');
    if (!address) throw new Error('Client address is missing');
    if (!createdBy) throw new Error('Creator (ModifyBy) is missing');

    const creatorId = typeof createdBy === 'string' ? createdBy : createdBy._id;

    // Check if client already exists
    const existingClient = await Client.findOne({ email, isDeleted: false });
    if (existingClient) {
      throw new Error('Client with this email already exists');
    }

    const client = new Client({
      name,
      shortName,
      email,
      phone,
      address,
      createdBy: creatorId,
      updatedBy: creatorId,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    await client.save();

    if (!client) {
      throw new Error('Error creating client');
    }

    // ✅ Log audit
    if (typeof createdBy !== 'string') {
      await logClientCreation(client, createdBy);
    }

    return client._id;
  } catch (error) {
    console.error('Error creating client:', error);
    throw error;
  }
};

export const deleteClient = async (_id: string, updatedBy: any) => {
  try {
    if (!_id) {
      return 'id is missing';
    }

    const updaterId = typeof updatedBy === 'string' ? updatedBy : updatedBy._id;

    // Check if client exists
    const existingClient = await Client.findById(_id);
    if (!existingClient) {
      return 'Client not found';
    }

    // Check if already deleted
    if (existingClient.active === false) {
      return 'Client already deleted';
    }

    // Soft delete - set isDeleted to true instead of actually deleting
    const updatedClient = await Client.findByIdAndUpdate(
      _id,
      {
        active: false,
        updatedAt: new Date(),
        updatedBy: updaterId
      },
      { new: true }
    );

    if (!updatedClient) {
      return 'Error deleting client';
    }

    // ✅ Log audit
    if (typeof updatedBy !== 'string') {
      await logClientDeletion(updatedClient, updatedBy);
    }

    return {
      success: true,
      message: 'Client deleted successfully',
      clientId: updatedClient._id
    };

  } catch (error) {
    console.error('Error deleting client:', error);
    return 'Error deleting client';
  }
};

export const editClient = async (clientId: string, clientData: any, user?: any) => {
  try {
    if (Object.keys(clientData).length === 1 && clientData.id) {
      return 'Some fields are missing';
    }
    if (clientId.length !== 24) {
      return "Id must be of 24 character"
    }
    if (!clientId) {
      return 'Client id is missing';
    }

    const previousClient = await Client.findById(clientId).lean();
    if (!previousClient) {
      return 'Client not found';
    }

    const updatedClient = await Client.findByIdAndUpdate(
      clientId,
      { ...clientData, updatedAt: new Date(), updatedBy: user?._id || clientData.ModifyBy },
      { new: true }
    );

    if (!updatedClient) {
      return 'Client not found';
    }

    // ✅ Log audit
    if (user) {
      await logClientUpdate(previousClient, updatedClient, user);
    }

    return updatedClient._id;
  } catch (error) {
    console.error('Error editing client:', error);
    return 'Error editing client';
  }
}

export const getAllClients = async (assignedClients?: string[]) => {
  try {
    let matchCondition: any = { active: { $ne: false } };

    // If assignedClients is provided, filter by these names
    if (assignedClients && Array.isArray(assignedClients) && assignedClients.length > 0) {
      matchCondition.name = { $in: assignedClients };
    }

    // Filter out deleted/inactive clients
    const clients = await Client.find(matchCondition)
      .populate('teams', 'name')
      .populate('updatedBy', 'firstName lastName')
      .sort({ name: 1 });

    if (!clients) {
      return 'No clients found';
    }

    // Map to include ModifyBy for frontend compatibility
    const clientsWithModifier = clients.map((client: any) => {
      const clientObj = client.toObject ? client.toObject() : client;
      const modifierName = client.updatedBy
        ? `${client.updatedBy.firstName || ''} ${client.updatedBy.lastName || ''}`.trim()
        : clientObj.ModifyBy || 'N/A';

      return {
        ...clientObj,
        ModifyBy: modifierName || 'N/A'
      };
    });

    return { clients: clientsWithModifier, noOfRecords: clients.length };
  } catch (error) {
    console.error('Error getting clients:', error);
    return 'Error getting clients';
  }
}

export const getAllClients_V2 = async (
  page: number = 1,
  limit: number = 10,
  search: string = '',
  filter: string = 'active',
  accessFilter?: { type: string, ids?: string[], names?: string[] }
) => {
  try {
    const skip = (page - 1) * limit;
    let matchCondition: any = {};

    // Build search condition
    if (search && search.trim() !== '') {
      matchCondition.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { address: { $regex: search, $options: 'i' } },
        { ModifyBy: { $regex: search, $options: 'i' } }
      ];
    }

    // Apply Client Access Scope
    if (accessFilter && accessFilter.type === 'SPECIFIC' && accessFilter.ids && accessFilter.ids.length > 0) {
      matchCondition._id = { $in: accessFilter.ids };
    } else if (accessFilter && accessFilter.type === 'SPECIFIC' && (!accessFilter.ids || accessFilter.ids.length === 0)) {
      // If specific but empty, show nothing
      return {
        success: true,
        clients: [],
        pagination: {
          currentPage: page,
          totalPages: 0,
          totalItems: 0,
          itemsPerPage: limit,
          hasNextPage: false,
          hasPreviousPage: false
        }
      };
    } else if (accessFilter && accessFilter.type === 'SPECIFIC_NAMES' && accessFilter.names && accessFilter.names.length > 0) {
      matchCondition.name = { $in: accessFilter.names };
    } else if (accessFilter && accessFilter.type === 'SPECIFIC_NAMES' && (!accessFilter.names || accessFilter.names.length === 0)) {
      return {
        success: true,
        clients: [],
        pagination: {
          currentPage: page,
          totalPages: 0,
          totalItems: 0,
          itemsPerPage: limit,
          hasNextPage: false,
          hasPreviousPage: false
        }
      };
    }

    // Apply filter based on status
    switch (filter) {
      case 'active':
        matchCondition.active = { $ne: false }; // Not deleted or doesn't exist
        break;
      case 'deleted':
        matchCondition.active = false;
        break;
      case 'all':
      default:
        // No additional filter for 'all'
        break;
    }

    // Get total count for pagination
    const totalCount = await Client.countDocuments(matchCondition);

    // Get paginated clients
    const clients = await Client.find(matchCondition)
      .populate('teams', 'name')
      .populate('updatedBy', 'firstName lastName')
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(); // Use lean() for better performance

    // Map to include ModifyBy for frontend compatibility
    const clientsWithModifier = clients.map((client: any) => {
      const modifierName = client.updatedBy
        ? `${client.updatedBy.firstName || ''} ${client.updatedBy.lastName || ''}`.trim()
        : client.ModifyBy || 'N/A';

      return {
        ...client,
        ModifyBy: modifierName || 'N/A'
      };
    });

    return {
      success: true,
      clients: clientsWithModifier,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalCount / limit),
        totalItems: totalCount,
        itemsPerPage: limit,
        hasNextPage: page < Math.ceil(totalCount / limit),
        hasPreviousPage: page > 1
      }
    };

  } catch (error) {
    console.error('Error in getAllClients_V2:', error);
    throw error;
  }
};

export const getClientById = async (clientId: string) => {
  try {
    if (clientId.length !== 24) {
      return "Id must be of 24 character"
    }
    const client = await Client.findById(clientId).populate('teams', 'name');
    if (!client) {
      return 'Client not found';
    }
    return client;
  } catch (error) {
    console.error('Error getting client:', error);
    return 'Error getting client';
  }
}

export const getClientDepartment = async (clientId: string) => {
  try {
    if (clientId.length !== 24) {
      return "Id must be of 24 character"
    }
    const client = await Client.findById(clientId);
    if (!client) {
      return 'Client not found';
    }
    return client.department;
  } catch (error) {
    console.error('Error getting client:', error);
    return 'Error getting client';
  }
}



// ================= BULK CLIENT CREATION SERVICE =================

interface BulkClientData {
  name: string;
  email: string;
  phone: string;
  address: string;
  department: string[];
}

interface BulkClientResult {
  successful: any[];
  failed: any[];
  duplicates: any[];
  summary: {
    total: number;
    created: number;
    failed: number;
    duplicates: number;
  };
}

// ✅ Main bulk creation service function
export const bulkCreateClients = async (
  clients: BulkClientData[],
  createdBy: string,
  skipDuplicates: boolean = true
): Promise<BulkClientResult> => {
  // ✅ Validate each client data first
  const validationResult = validateBulkClientData(clients);
  if (validationResult.hasErrors) {
    throw new Error(`Validation errors: ${validationResult.errors.join(', ')}`);
  }

  // ✅ Process the bulk creation
  return await processBulkClientCreation(clients, createdBy, skipDuplicates);
};

// ✅ Validation service function
const validateBulkClientData = (clients: BulkClientData[]) => {
  const errors: string[] = [];
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const phoneRegex = /^[+]?[\d\s\-\(\)]{7,15}$/; // Basic phone validation

  clients.forEach((client, index) => {
    const requiredFields = ['name', 'email', 'phone', 'address', 'department'];
    const missingFields = requiredFields.filter(field => {
      if (field === 'department') {
        return !client[field] || !Array.isArray(client[field]) || client[field].length === 0;
      }
      return !client[field as keyof BulkClientData];
    });

    if (missingFields.length > 0) {
      errors.push(`Client ${index + 1}: Missing fields - ${missingFields.join(', ')}`);
    }

    // Email validation
    if (client.email && !emailRegex.test(client.email)) {
      errors.push(`Client ${index + 1}: Invalid email format - ${client.email}`);
    }

    // Phone validation
    if (client.phone && !phoneRegex.test(client.phone)) {
      errors.push(`Client ${index + 1}: Invalid phone format - ${client.phone}`);
    }

    // Name length validation
    if (client.name && client.name.length < 2) {
      errors.push(`Client ${index + 1}: Name must be at least 2 characters`);
    }
  });

  return {
    hasErrors: errors.length > 0,
    errors
  };
};

// ✅ Core processing service function
const processBulkClientCreation = async (
  clients: BulkClientData[],
  createdBy: string,
  skipDuplicates: boolean = true
): Promise<BulkClientResult> => {
  const results: BulkClientResult = {
    successful: [],
    failed: [],
    duplicates: [],
    summary: {
      total: clients.length,
      created: 0,
      failed: 0,
      duplicates: 0,
    }
  };

  try {
    // ✅ Check for existing emails in bulk
    const emails = clients.map(client => client.email.toLowerCase());
    const existingEmails = await Client.find(
      {
        email: { $in: emails },
        isDeleted: { $ne: true }
      },
      { email: 1 }
    ).lean();
    const existingEmailSet = new Set(existingEmails.map(e => e.email));

    // ✅ Also check for existing names (if name should be unique)
    const names = clients.map(client => client.name.toLowerCase().trim());
    const existingNames = await Client.find(
      {
        name: { $in: names },
        isDeleted: { $ne: true }
      },
      { name: 1 }
    ).lean();
    const existingNameSet = new Set(existingNames.map(c => c.name.toLowerCase()));

    // ✅ Process each client
    for (let i = 0; i < clients.length; i++) {
      const clientData = clients[i];

      try {
        // Check for duplicate email
        if (existingEmailSet.has(clientData.email.toLowerCase())) {
          if (skipDuplicates) {
            results.duplicates.push({
              index: i + 1,
              email: clientData.email,
              reason: "Email already exists",
              clientData: clientData
            });
            results.summary.duplicates++;
            continue;
          } else {
            results.failed.push({
              index: i + 1,
              email: clientData.email,
              reason: "Email already exists",
              clientData: clientData
            });
            results.summary.failed++;
            continue;
          }
        }

        // Check for duplicate name (optional - remove if names can be duplicate)
        if (existingNameSet.has(clientData.name.toLowerCase().trim())) {
          if (skipDuplicates) {
            results.duplicates.push({
              index: i + 1,
              name: clientData.name,
              reason: "Client name already exists",
              clientData: clientData
            });
            results.summary.duplicates++;
            continue;
          } else {
            results.failed.push({
              index: i + 1,
              name: clientData.name,
              reason: "Client name already exists",
              clientData: clientData
            });
            results.summary.failed++;
            continue;
          }
        }

        // ✅ Create single client using service function
        const createdClient = await createSingleClientForBulk(clientData, createdBy);

        // ✅ Add to successful results
        results.successful.push({
          index: i + 1,
          clientId: createdClient._id,
          name: createdClient.name,
          email: createdClient.email,
          clientData: createdClient
        });

        results.summary.created++;

        // Add email and name to existing sets to prevent duplicates in same batch
        existingEmailSet.add(clientData.email.toLowerCase());
        existingNameSet.add(clientData.name.toLowerCase().trim());

      } catch (error: any) {
        console.error(`Error creating client ${i + 1}:`, error);
        results.failed.push({
          index: i + 1,
          email: clientData.email,
          name: clientData.name,
          reason: error.message,
          clientData: clientData
        });
        results.summary.failed++;
      }
    }

    return results;

  } catch (error: any) {
    console.error('Error in bulk client creation process:', error);
    throw error;
  }
};

// ✅ Create single client for bulk operation
const createSingleClientForBulk = async (
  clientData: BulkClientData,
  createdBy: string
) => {
  try {
    // ✅ Create client document
    const client = new Client({
      name: clientData.name,
      email: clientData.email.toLowerCase(),
      phone: clientData.phone,
      address: clientData.address,
      department: clientData.department,
      createdBy,
      updatedBy: createdBy,
      createdAt: new Date(),
      ModifyAt: new Date(),
      isDeleted: false,
      active: true
    });

    // ✅ Save client
    await client.save();

    if (!client) {
      throw new Error('Error creating client');
    }

    return client.toObject();

  } catch (error: any) {
    console.error('Error creating single client:', error);
    throw error;
  }
};
