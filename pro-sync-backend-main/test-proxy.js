const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

async function testUploadProxy() {
  try {
    const formData = new FormData();
    formData.append('name', 'Test Template');
    formData.append('type', 'Offer');
    formData.append('file', fs.createReadStream('./test.docx'));

    const res = await axios.post('http://localhost/api/hrms/document-templates', formData, {
      headers: formData.getHeaders()
    });
    console.log(res.data);
  } catch (err) {
    console.error(err.response ? err.response.data : err.message);
  }
}
testUploadProxy();
