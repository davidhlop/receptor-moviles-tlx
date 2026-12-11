const axios = require('axios');
const process = require('node:process');
const Logger = require('./logger.js');
const FormData = require('form-data');

class Livink {

    SEND_TO_LIVINK_ENABLED = true;
    //SEND_TO_LIVINK_LOCATIONS = ["UTL009", "UTL010"];
    SEND_TO_LIVINK_LOCATIONS = ["UTTM001", "UTTM003", "UTTM005", "UTTM004", "UTTM002","UTTM007", "UTTM006","UTTM009"];
    UPLOAD_TIMEOUT = 5*1000; //5 secs
    UPLOAD_URL = null;
    dataToSend = null;
    logger;

    constructor() {
        this.dataToSend = [];
        this.UPLOAD_URL = "http://localhost:90/upload/vidar"; //Livink URL
        this.logger = Logger.getLogger();
        if (this.SEND_TO_LIVINK_ENABLED) {
            setTimeout(this.uploadToLivink.bind(this), this.UPLOAD_TIMEOUT);
        }
    }

    send(incident) {

        if (!this.SEND_TO_LIVINK_ENABLED) {
            return;
        }

        if (!this.SEND_TO_LIVINK_LOCATIONS.includes(incident.locationCode))
        {
            this.logger.info(`Not sending to Livink from location ${incident.locationCode}`);
            return;
        }
        
        let form = new FormData();
        form.append('token', 'xPkCFJ03v5tipjI904aagEQmeLBMQV');
        form.append('device', incident.cameraId);
        form.append('location', incident.locationCode);
        form.append('cameraId', incident.cameraId);
        form.append('readDate', incident.readDate);
        form.append('internalId', incident.internalId);
        form.append('speedLimit', incident.speedLimit);
        form.append('speed', incident.speed);
        form.append('lpn', incident.lpn);
        form.append('make', incident.make);
        form.append('model', incident.model);
        form.append('submodel', incident.submodel);
        form.append('category', incident.category);
        form.append('color', incident.color);
        form.append("lane", incident.lane);
        if (incident.image1Path != null) form.append("image1Path", incident.image1Path);
        if (incident.image2Path != null) form.append("image2Path", incident.image2Path);
        if (incident.image3Path != null) form.append("image3Path", incident.image3Path);
        /*if (incident.image1Path != null) form.append("file1", incident.image1Path);
        if (incident.image2Path != null) form.append("file2", incident.image2Path);
        if (incident.image3Path != null) form.append("file3", incident.image3Path);*/

        this.logger.info("Read Date: " + incident.readDate + ", LPN: " + incident.lpn + 
            ", Dev: " + incident.cameraId + ", Loc: " + incident.locationCode + ", Speed: " +
            incident.speed + ", SpeedLimit: " + incident.speedLimit);


        const requestConfig = {
          headers: {
            ...form.getHeaders()
          }
        };

        if (this.SEND_TO_LIVINK_ENABLED) {
            this.dataToSend.push({
                url: this.UPLOAD_URL,
                form: form,
                requestConfig: requestConfig
            });
            this.logger.info(`Send to Livink size: ${this.dataToSend.length}`);
        }
    }

    uploadToLivink() {
        if (typeof this.dataToSend === "undefined") {
            this.logger.warn(process.pid + ": Livink: Data to send is Undefined");
            return;
        }
        if (this.dataToSend.length > 0) {
            let debugSending = false;
            this.logger.info(process.pid + ": uploadToLivink(). Size: " + this.dataToSend.length);
            let requestsCS = [];
            const maxToSendToCs = 10;
            let numSentToCs = 0;
            while (this.dataToSend.length > 0 && numSentToCs < maxToSendToCs) {
                var data = this.dataToSend.shift();
                currentUrl = data.url;
                currentForm = data.form;
                currentRequestConfig = data.requestConfig;
                if (data.debugPrint) {
                    console.log(currentForm);
                    debugSending = true;
                }
                requestsCS.push(axios.post(currentUrl, currentForm, currentRequestConfig));
                numSentToCs++;
            }
            this.logger.info(process.pid + ": Sending " + requestsCS.length + " requests to Livink...");
            try {
                axios.all(requestsCS)
                .then((responses) => {
                    let responsesReceived = 0;
                    /*if (debugSending) {
                        responses.forEach((resp) => {
                            console.log(resp);
                        });
                    }*/
                    this.logger.info(process.pid + ": " + responses.length + " Livink Responses received");
                    //logger.info(process.pid + ": Finished sending to CS. Setting timeout...");
                    setTimeout(this.uploadToLivink.bind(this), 1);
                })
                .catch(error => { 
                    this.logger.warn(process.pid + ": Warn sending to Livink");
                    this.logger.warn(error);
                    setTimeout(this.uploadToLivink.bind(this), this.UPLOAD_TIMEOUT);
                });
            } catch (e) {
                this.logger.error(process.pid + ": Exception sending to Livink");
                setTimeout(this.uploadToLivink.bind(this), this.UPLOAD_TIMEOUT);
            }
            
        } else {
            //this.logger.info(process.pid + ": Nothing to send to CS. Setting timeout...");
            setTimeout(this.uploadToLivink.bind(this), this.UPLOAD_TIMEOUT);
        }
    }
}

module.exports = Livink;