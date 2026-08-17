import FeedbackModel from "../models/feedbackModel/feedbackModel";


export const addFeedback = async(body:any)=>{
    try {
        const { name, rating, description, }= body
        if(!name || !rating || !description ){
            return {message:'Some fields are missing'}
        }
        const createdAt = new Date();

        const saveFeedback = new FeedbackModel({
            name,
            rating,
            description,
            createdAt,
        })
        await saveFeedback.save()

        if(!saveFeedback){
            return {message:'Error while saving feedback'};
        }else{
            return {message:'Feedback saved successfully' };
        }
        
    } catch (error) {
        console.log('Error while saving feedback');  
        return {message:'Error while saving feedback'}; 
    }
}

export const getAllFeedback = async(id:any)=>{
    try {
            const getFeedback = await FeedbackModel.find({})
            if(getFeedback.length === 0){
                return {message:'No feedback found'};
            }else{
                return {leaves:getFeedback, noOfRecord:getFeedback.length};
            }
        }
    catch (error) {
        console.log('Error while fetching feedback');  
        return {message:'Error while fetching feedback'};
    }
}