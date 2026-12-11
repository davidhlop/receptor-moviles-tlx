const axios = require('axios');
const process = require('node:process');
const Logger = require('./logger.js');
const FormData = require('form-data');

class CivilSecurity {

    SEND_TO_CS_ENABLED = false;
    UPLOAD_TO_CS_TIMEOUT = 5*1000; //5 secs
    UPLOAD_URL = null;
    UPLOAD_URL_ALT = null;
    dataToSend = null;
    logger;

    constructor() {
        this.dataToSend = [];
        this.UPLOAD_URL = "http://192.168.1.67:91/upload/vidar"; //Civil security URL
        this.UPLOAD_URL_ALT = "http://192.168.1.67:91/upload/vidar-alt"; //Civil security URL
        this.logger = Logger.getLogger();
        if (this.SEND_TO_CS_ENABLED) {
            setTimeout(this.uploadToCivilSecurity.bind(this), this.UPLOAD_TO_CS_TIMEOUT);
        }
    }

    send(incident) {

        if (!this.SEND_TO_CS_ENABLED) {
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

        form.append("country", incident.country);
        form.append("state", incident.state);
        form.append("confidence", incident.confidence);
        form.append("modelConfidence", incident.modelConfidence);
        form.append("categoryConfidence", incident.categoryConfidence);
        form.append("colorConfidence", incident.colorConfidence);

        let incidentData = {
            token: 'xPkCFJ03v5tipjI904aagEQmeLBMQV',
            device: incident.cameraId,
            location: incident.locationCode,
            cameraId: incident.cameraId,
            readDate: incident.readDate,
            internalId: incident.internalId,
            speedLimit: incident.speedLimit,
            speed: incident.speed,
            lpn: incident.lpn,
            make: incident.make,
            model: incident.model,
            submodel: incident.submodel,
            category: incident.category,
            color: incident.color,
            lane: incident.lane,
            country: incident.country,
            state: incident.state,
            confidence: incident.confidence,
            modelConfidence: incident.modelConfidence,
            categoryConfidence: incident.categoryConfidence,
            colorConfidence: incident.colorConfidence
        };

        if (incident.image1Path != null) incidentData.image1Path = incident.image1Path;
        if (incident.image2Path != null) incidentData.image2Path = incident.image2Path;
        if (incident.image3Path != null) incidentData.image3Path = incident.image3Path;

        //form.append("superarray", JSON.stringify([{"token": "abc"}, {"token": "def"}]));

        //TODO temporal
        let debugPrint = false;
        /*if (incident.locationCode.indexOf("UT443") > -1) {
            this.logger.info(`***** Should send 443: ${incident.lpn} / ${incident.readDate}`);
            debugPrint = true;
        }*/

        /*if (incident.image1Path != null) {
            form.append("image1Path", incident.image1Path);
        }
        if (incident.image2Path != null) {
            form.append("image2Path", incident.image2Path);
        }
        if (incident.image3Path != null) {
            form.append("image3Path", incident.image3Path);
        }*/

        const requestConfig = {
          headers: {
            ...form.getHeaders()
          }
        };

        if (this.SEND_TO_CS_ENABLED) {
            this.dataToSend.push({
                url: this.UPLOAD_URL,
                form: form,
                requestConfig: requestConfig,
                debugPrint: debugPrint,
                incidentData: incidentData
            });
            /*if (this.dataToSend.length > 100) {
                this.logger.info(`Send to CS size: ${this.dataToSend.length}`);
            }*/
            /*if (this.dataToSend.length == 1) {
                console.log(this.dataToSend[0]);
                let req = axios.post(
                    this.dataToSend[0].url, 
                    this.dataToSend[0].form,
                    this.dataToSend[0].requestConfig);

                axios.all([req])
                .then((responses) => {
                    responses.forEach((resp) => {
                        this.logger.info("Response received");
                    });
                    this.logger.info(process.pid + ": Finished sending to CS. Setting timeout...");
                    //setTimeout(uploadToCivilSecurity, 1);
                })
                .catch(error => { 
                    this.logger.warn(process.pid + ": Warn sending to CS");
                    this.logger.warn(error);
                    //setTimeout(uploadToCivilSecurity, 1);
                });
            }*/
        }
    }

    uploadToCivilSecurity() {
        if (typeof this.dataToSend === "undefined") {
            this.logger.warn(process.pid + ": Data to send is Undefined");
            return;
        }
        if (this.dataToSend.length > 0) {
            let debugSending = false;
            //this.logger.info(process.pid + ": uploadToCivilSecurity(). Size: " + this.dataToSend.length);
            let requestsCS = [];
            const maxToSendToCs = 50;
            let numSentToCs = 0;
            let incidentDataArray = []; //new
            let incidentDataForm = new FormData();
            let incidentDataPost = null;

            while (this.dataToSend.length > 0 && numSentToCs < maxToSendToCs) {
                var data = this.dataToSend.shift();
                currentUrl = data.url;
                currentForm = data.form;
                currentRequestConfig = data.requestConfig;
                if (data.debugPrint) {
                    console.log(currentForm);
                    debugSending = true;
                }
                //requestsCS.push(axios.post(currentUrl, currentForm, currentRequestConfig));
                numSentToCs++;
                incidentDataArray.push(data.incidentData); //new
            }

            incidentDataForm.append("incidents", JSON.stringify(incidentDataArray));

            const requestConfig = {
                headers: {
                  ...incidentDataForm.getHeaders()
                }
            };
            incidentDataPost = axios.post(this.UPLOAD_URL_ALT, incidentDataForm, requestConfig);

            //this.logger.info(process.pid + ": Sending " + requestsCS.length + " requests to Civil Security...");
            try {
                axios.all([incidentDataPost]).then((responses) => {
                    let responsesReceived = 0;
                    if (debugSending) {
                        responses.forEach((resp) => {
                            console.log(resp);
                        });
                    }
                    //this.logger.info(process.pid + ": " + responses.length + " Responses received");
                    //logger.info(process.pid + ": Finished sending to CS. Setting timeout...");
                    setTimeout(this.uploadToCivilSecurity.bind(this), 1);
                })
                .catch(error => { 
                    this.logger.warn(process.pid + ": Warn sending to CS");
                    this.logger.warn(error);
                    setTimeout(this.uploadToCivilSecurity.bind(this), this.UPLOAD_TO_CS_TIMEOUT);
                });
                /*axios.all(requestsCS)
                .then((responses) => {
                    let responsesReceived = 0;
                    if (debugSending) {
                        responses.forEach((resp) => {
                            console.log(resp);
                        });
                    }
                    //this.logger.info(process.pid + ": " + responses.length + " Responses received");
                    //logger.info(process.pid + ": Finished sending to CS. Setting timeout...");
                    setTimeout(this.uploadToCivilSecurity.bind(this), 1);
                })
                .catch(error => { 
                    this.logger.warn(process.pid + ": Warn sending to CS");
                    this.logger.warn(error);
                    setTimeout(this.uploadToCivilSecurity.bind(this), this.UPLOAD_TO_CS_TIMEOUT);
                });*/
            } catch (e) {
                this.logger.error(process.pid + ": Exception sending to CS");
                setTimeout(this.uploadToCivilSecurity.bind(this), this.UPLOAD_TO_CS_TIMEOUT);
            }
            
        } else {
            //this.logger.info(process.pid + ": Nothing to send to CS. Setting timeout...");
            setTimeout(this.uploadToCivilSecurity.bind(this), this.UPLOAD_TO_CS_TIMEOUT);
        }
    }
}

module.exports = CivilSecurity;