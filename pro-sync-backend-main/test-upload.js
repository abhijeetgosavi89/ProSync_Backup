const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

async function testUpload() {
  try {
    const formData = new FormData();
    formData.append('name', 'Test Template');
    formData.append('type', 'Offer');
    formData.append('file', fs.createReadStream('./test.docx'));

    const res = await axios.post('http://localhost:8080/hrms/document-templates', formData, {
      headers: {
        ...formData.getHeaders(),
        'Authorization': 'Bearer YOUR_TOKEN_HERE', // the backend bypasses token if we mock it, or throw 401. Let's see if it's 401 or 500.
      }
    });
    console.log(res.data);
  } catch (err) {
    console.error(err.response ? err.response.data : err.message);
  }
}
testUpload();
