export interface User {
    id: number;
    name:[{
      firstName: { type: String, required: true },
      lastName: { type: String, required: true },
    }],
    email: string;
    password: string;
    isAdmin: string;
    isDeleted: boolean;
    createdAt: Date;
    updatedAt: Date;
  }
  
  export interface AuthPayload {
    userId: number;
    email: string;
  }
  